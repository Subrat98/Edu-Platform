from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.catalogue.models import CopyStatus
from apps.circulation.services import issue_book, return_book
from apps.core.choices import Role

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def make_user(username, role, password="pass1234"):
    return User.objects.create_user(username=username, password=password, name=username, role=role)


def login(client, username, password="pass1234"):
    response = client.post("/api/auth/login/", {"identifier": username, "password": password}, format="json")
    assert response.status_code == 200, response.data
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")


class TestReportsPermissions:
    def test_staff_has_no_reports_access(self, settings_obj, client):
        # buildDefaultMatrix() gives `staff` no `reports` entry at all.
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/reports/dashboard-totals/").status_code == 403

    def test_principal_can_view_reports(self, settings_obj, client):
        make_user("principal1", Role.PRINCIPAL)
        login(client, "principal1")
        assert client.get("/api/reports/dashboard-totals/").status_code == 200

    def test_anonymous_cannot_view_reports(self, client):
        assert client.get("/api/reports/dashboard-totals/").status_code == 401


class TestDashboardTotals:
    def test_totals_reflect_actual_data(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book(total_copies=3)
        make_book(total_copies=2, is_retired=True)  # Retired book should not be counted
        issue_book(member=member, book=book)

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/dashboard-totals/")
        assert response.status_code == 200
        assert response.data["totalBookTitles"] == 1
        assert response.data["totalBookCopies"] == 3
        assert response.data["activeMembers"] == 1
        assert response.data["activeLoans"] == 1


class TestCategoryDistribution:
    def test_groups_by_category(self, settings_obj, make_book, client):
        make_book(category="Science")
        make_book(category="Science")
        make_book(category="Arts")
        # Retired and reference-only books should be excluded
        make_book(category="Arts", is_retired=True)
        make_book(category="Commerce", library_use_only=True)

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/category-distribution/")
        assert response.status_code == 200
        counts = {row["category"]: row["count"] for row in response.data}
        assert counts["Science"] == 2
        assert counts["Arts"] == 1
        assert counts["Commerce"] == 0
        assert counts["Journals and Magazines"] == 0


class TestOverdueSummary:
    def test_buckets_overdue_loans(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=5)
        loan.save(update_fields=["due_date"])

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/overdue-summary/")
        assert response.status_code == 200
        bucket_counts = {row["range"]: row["count"] for row in response.data}
        assert bucket_counts["1-7"] == 1


class TestMonthlyCirculation:
    def test_returns_requested_number_of_months(self, settings_obj, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/monthly-circulation/?months=3")
        assert response.status_code == 200
        assert len(response.data) == 3

    def test_current_month_counts_issued_loan(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        issue_book(member=member, book=book)

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/monthly-circulation/?months=1")
        assert response.data[0]["issued"] == 1


class TestActivityFeed:
    def test_includes_issue_and_return_events(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        return_book(loan=loan)

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/activity-feed/")
        assert response.status_code == 200
        types = {event["type"] for event in response.data}
        assert "LOAN_ISSUED" in types
        assert "LOAN_RETURNED" in types


class TestHoldingsSummary:
    def test_holdings_summary_computes_classification_and_overall(self, settings_obj, make_book, client):
        b1 = make_book(title="Physics 101", category="Science", department="Physics", price=100, total_copies=2)
        b2 = make_book(title="Economics 101", category="Commerce", department="Commerce", price=200, total_copies=3)
        c1 = b1.copies.first()
        c1.status = CopyStatus.ISSUED
        c1.save()
        c2 = b2.copies.first()
        c2.status = CopyStatus.HELD
        c2.save()

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/holdings-summary/")
        assert response.status_code == 200
        overall = response.data["overall"]
        assert overall["titles"] == 2
        assert overall["totalCopies"] == 5
        assert overall["totalValuation"] == 800.0
        assert overall["availableCopies"] == 3
        # 1 issued, 1 held: only the issued copy must be counted as currently issued
        assert overall["issuedCopies"] == 1

        by_class = {c["classification"]: c for c in response.data["byClassification"]}
        assert by_class["Science"]["titles"] == 1
        assert by_class["Science"]["issuedCopies"] == 1
        assert by_class["Commerce"]["titles"] == 1
        # Commerce has 1 held copy, but 0 issued copies
        assert by_class["Commerce"]["issuedCopies"] == 0

    def test_expired_request_hold_is_swept_and_restored_to_available(self, settings_obj, make_book, make_member, client):
        from apps.circulation.models import BookRequest, BookRequestStatus

        book = make_book(total_copies=1)
        copy = book.copies.first()
        copy.status = CopyStatus.HELD
        copy.save()

        member = make_member()
        # Request approved 5 days ago, expired 2 days ago
        BookRequest.objects.create(
            member=member,
            book=book,
            held_copy=copy,
            status=BookRequestStatus.APPROVED,
            requested_date=timezone.localdate() - timedelta(days=5),
            expiry_date=timezone.localdate() - timedelta(days=2),
        )

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/holdings-summary/")
        assert response.status_code == 200
        # The expired hold should have been swept, restoring availableCopies to 1
        assert response.data["overall"]["availableCopies"] == 1


class TestDepartmentHoldings:
    def test_department_holdings_groups_by_department(self, settings_obj, make_book, client):
        b = make_book(title="Bio Book", department="Botany", total_copies=4)
        c = b.copies.first()
        c.status = CopyStatus.ISSUED
        c.save()

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/department-holdings/")
        assert response.status_code == 200
        botany = next((d for d in response.data if d["department"] == "Botany"), None)
        assert botany is not None
        assert botany["titles"] == 1
        assert botany["totalCopies"] == 4
        assert botany["issuedCopies"] == 1


class TestAssetValuation:
    def test_asset_valuation_computes_totals(self, settings_obj, make_book, client):
        make_book(title="Science Lab", category="Science", price=150, total_copies=2)

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/asset-valuation/")
        assert response.status_code == 200
        assert response.data["totalAssetValue"] == 300.0
        science = next((i for i in response.data["items"] if i["category"] == "Science"), None)
        assert science is not None
        assert science["totalCopies"] == 2
        assert science["totalValue"] == 300.0


class TestReportsBooksPage:
    def test_server_pagination_and_classification_filter(self, settings_obj, make_book, client):
        make_book(title="Calculus", category="Science", department="Mathematics", accession_number="MATH001")
        make_book(title="Macroeconomics", category="Commerce", department="Commerce", accession_number="COMM001")

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/reports/books/?view=all&classification=Commerce")
        assert response.status_code == 200
        assert response.data["count"] == 1
        assert response.data["results"][0]["accessionNumber"] == "COMM001"

    def test_journals_appear_in_journals_and_magazines_drilldown(self, settings_obj, client):
        from apps.journals.models import Journal, JournalPublishStatus

        user = make_user("admin1", Role.ADMIN)
        login(client, "admin1")

        Journal.objects.create(
            title="Nature Medical Review",
            author="Dr. Smith",
            classification="Journals",
            publish_status=JournalPublishStatus.PUBLISHED,
            uploaded_by=user,
        )

        response = client.get("/api/reports/books/?view=all&classification=Journals%20%26%20Magazines")
        assert response.status_code == 200
        assert response.data["count"] == 1
        journal_row = response.data["results"][0]
        assert journal_row["title"] == "Nature Medical Review"
        assert journal_row["author"] == "Dr. Smith"
        assert journal_row["shelfLocation"] == "Digital Library"
        assert journal_row["availableCopies"] == 1
        assert journal_row["totalCopies"] == 1
        assert journal_row["accessionNumber"].startswith("JRN-")

    def test_journals_appear_in_holdings_summary_and_category_distribution(self, settings_obj, client):
        from apps.journals.models import Journal, JournalPublishStatus

        user = make_user("admin1", Role.ADMIN)
        login(client, "admin1")

        Journal.objects.create(
            title="Lancet Journal",
            author="Lancet Editorial",
            classification="Journals",
            publish_status=JournalPublishStatus.PUBLISHED,
            uploaded_by=user,
        )

        holdings_res = client.get("/api/reports/holdings-summary/")
        assert holdings_res.status_code == 200
        by_class = {c["classification"]: c for c in holdings_res.data["byClassification"]}
        assert by_class["Journals & Magazines"]["titles"] == 1
        assert by_class["Journals & Magazines"]["totalCopies"] == 1
        assert by_class["Journals & Magazines"]["availableCopies"] == 1
        assert holdings_res.data["overall"]["titles"] == 1

        cat_res = client.get("/api/reports/category-distribution/")
        assert cat_res.status_code == 200
        counts = {c["category"]: c["count"] for c in cat_res.data}
        assert counts["Journals and Magazines"] == 1

        dash_res = client.get("/api/reports/dashboard-totals/")
        assert dash_res.status_code == 200
        assert dash_res.data["totalBookTitles"] == 1
        assert dash_res.data["totalBookCopies"] == 1



class TestUsageReport:
    def test_usage_report_returns_aggregated_metrics(self, settings_obj, make_book, client):
        make_book(title="Algorithms", accession_number="ALGO01")
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")

        response = client.get("/api/reports/usage-report/")
        assert response.status_code == 200
        assert "totalTitles" in response.data
        assert response.data["totalTitles"] >= 1
        assert "circulatingCount" in response.data
        assert "zeroCirculationCount" in response.data
        assert "mostIssued" in response.data
        assert "leastIssued" in response.data


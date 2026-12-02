from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.choices import Role

from ..models import Fine, FineStatus
from ..services import issue_book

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


def login_as_student(client, member):
    """make_member() already auto-provisions a student User (via
    create_member -> ensure_student_user_for_member) with a random, unknown
    temp password — reset it to a known one here so the test can log in."""
    student_user = User.objects.get(member=member)
    student_user.set_password("pass1234")
    student_user.save(update_fields=["password"])
    login(client, student_user.username)


class TestIssueEndpointPermissions:
    def test_staff_can_issue_books(self, settings_obj, make_member, make_book, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        member = make_member()
        book = make_book()
        response = client.post(
            "/api/loans/issue/",
            {"memberId": member.member_id, "accessionNumber": book.accession_number},
            format="json",
        )
        assert response.status_code == 201, response.data
        assert response.data["status"] == "Active"

    def test_principal_cannot_issue_books(self, settings_obj, make_member, make_book, client):
        # buildDefaultMatrix() gives principal no `circulation` entry at all.
        make_user("principal1", Role.PRINCIPAL)
        login(client, "principal1")
        member = make_member()
        book = make_book()
        response = client.post(
            "/api/loans/issue/",
            {"memberId": member.member_id, "accessionNumber": book.accession_number},
            format="json",
        )
        assert response.status_code == 403

    def test_issue_with_unknown_member_is_404(self, settings_obj, make_book, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        book = make_book()
        response = client.post(
            "/api/loans/issue/", {"memberId": "MEM-9999", "accessionNumber": book.accession_number}, format="json"
        )
        assert response.status_code == 404

    def test_issue_business_rule_rejection_is_400(self, settings_obj, make_member, make_book, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        member = make_member()
        book = make_book(library_use_only=True)
        response = client.post(
            "/api/loans/issue/",
            {"memberId": member.member_id, "accessionNumber": book.accession_number},
            format="json",
        )
        assert response.status_code == 400


class TestReturnAndRenewEndpoints:
    def test_staff_can_return_and_renew(self, settings_obj, make_member, make_book, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data

        renew_response = client.post(f"/api/loans/{loan.id}/renew/")
        assert renew_response.status_code == 200

        return_response = client.post(f"/api/loans/{loan.id}/return/")
        assert return_response.status_code == 200
        assert "fineAmount" in return_response.data

    def test_staff_can_edit_loan(self, settings_obj, make_member, make_book, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        new_due_date = str(loan.due_date + timedelta(days=5))

        edit_response = client.patch(
            f"/api/loans/{loan.id}/edit/",
            {"dueDate": new_due_date},
            format="json",
        )
        assert edit_response.status_code == 200
        assert edit_response.data["dueDate"] == new_due_date


class TestFinePermissions:
    def test_staff_can_view_fines_but_not_waive(self, settings_obj, make_member, make_book, client):
        # matrix: staff has fines:[view] only — no edit.
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/fines/").status_code == 200

    def test_admin_can_waive_fine(self, settings_obj, make_member, make_book, client):
        from datetime import timedelta

        from django.utils import timezone

        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=5)
        loan.save(update_fields=["due_date"])

        from ..services import return_book

        return_book(loan=loan)
        fine = loan.fine

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.post(f"/api/fines/{fine.id}/waive/", {"reason": "Goodwill waiver."}, format="json")
        assert response.status_code == 200
        assert response.data["status"] == "Waived"

    def test_staff_cannot_waive_fine(self, settings_obj, make_member, make_book, client):
        from datetime import timedelta

        from django.utils import timezone

        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=5)
        loan.save(update_fields=["due_date"])

        from ..services import return_book

        return_book(loan=loan)
        fine = loan.fine

        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        response = client.post(f"/api/fines/{fine.id}/waive/", {"reason": "Trying anyway."}, format="json")
        assert response.status_code == 403


class TestAdminLibrarianAccruingFines:
    def test_admin_and_librarian_see_accruing_fine(self, settings_obj, make_member, make_book, client):
        from datetime import timedelta
        from django.utils import timezone

        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        # 1 day late = Rs 2 fine
        loan.due_date = timezone.localdate() - timedelta(days=1)
        loan.save(update_fields=["due_date"])

        # Librarian can see it
        make_user("librarian1", Role.LIBRARIAN)
        login(client, "librarian1")
        response = client.get("/api/fines/")
        assert response.status_code == 200
        results = response.data.get("results", response.data)
        assert len(results) >= 1
        accruing = next(f for f in results if f["id"] == f"accruing-{loan.id}")
        assert accruing["amount"] == Decimal("2.00")
        assert accruing["overdueDays"] == 1
        assert accruing["status"] == "accruing"
        assert accruing["isAccruing"] is True

        # Totals includes it in pending and accruing
        totals_resp = client.get("/api/fines/totals/")
        assert totals_resp.status_code == 200
        assert totals_resp.data["accruing"] == Decimal("2.00")
        assert totals_resp.data["pending"] == Decimal("2.00")

    def test_admin_can_collect_accruing_fine(self, settings_obj, make_member, make_book, client):
        from datetime import timedelta
        from django.utils import timezone

        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=2)
        loan.save(update_fields=["due_date"])

        make_user("admin2", Role.ADMIN)
        login(client, "admin2")
        response = client.post(f"/api/fines/accruing-{loan.id}/collect/")
        assert response.status_code == 200
        assert response.data["status"] == "Collected"
        assert Decimal(str(response.data["amount"])) == Decimal("4.00")

        # Verify DB fine was created
        loan.refresh_from_db()
        assert loan.fine is not None
        assert loan.fine.status == FineStatus.COLLECTED
        assert loan.fine.amount == Decimal("4.00")

    def test_admin_can_waive_accruing_fine(self, settings_obj, make_member, make_book, client):
        from datetime import timedelta
        from django.utils import timezone

        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=2)
        loan.save(update_fields=["due_date"])

        make_user("admin3", Role.ADMIN)
        login(client, "admin3")
        response = client.post(
            f"/api/fines/accruing-{loan.id}/waive/",
            {"reason": "First offence waiver."},
            format="json",
        )
        assert response.status_code == 200
        assert response.data["status"] == "Waived"
        assert response.data["reason"] == "First offence waiver."

        loan.refresh_from_db()
        assert loan.fine is not None
        assert loan.fine.status == FineStatus.WAIVED



class TestStudentSelfService:
    def test_student_can_create_and_cancel_own_request(self, settings_obj, make_member, make_book, client):
        member = make_member()
        login_as_student(client, member)

        book = make_book()
        create_response = client.post(
            "/api/student/requests/", {"accessionNumber": book.accession_number}, format="json"
        )
        assert create_response.status_code == 201, create_response.data

        request_id = create_response.data["id"]
        cancel_response = client.post(f"/api/student/requests/{request_id}/cancel/")
        assert cancel_response.status_code == 200
        assert cancel_response.data["status"] == "Cancelled"

    def test_student_cannot_see_staff_requests_endpoint(self, settings_obj, make_member, client):
        member = make_member()
        login_as_student(client, member)
        response = client.get("/api/requests/")
        assert response.status_code == 403

    def test_student_only_sees_own_loans(self, settings_obj, make_member, make_book, client):
        member_a = make_member()
        member_b = make_member()
        book_a = make_book()
        book_b = make_book()
        issue_book(member=member_a, book=book_a)
        issue_book(member=member_b, book=book_b)

        login_as_student(client, member_a)

        response = client.get("/api/student/loans/")
        assert response.status_code == 200
        assert response.data["count"] == 1
        assert response.data["results"][0]["accessionNumber"] == book_a.accession_number

    def test_student_only_sees_own_fines(self, settings_obj, make_member, make_book, client):
        from datetime import timedelta

        from django.utils import timezone

        from ..services import return_book

        member_a = make_member()
        member_b = make_member()
        book_a = make_book()
        book_b = make_book()
        loan_a = issue_book(member=member_a, book=book_a).data
        loan_b = issue_book(member=member_b, book=book_b).data
        for loan in (loan_a, loan_b):
            loan.due_date = timezone.localdate() - timedelta(days=5)
            loan.save(update_fields=["due_date"])
        return_book(loan=loan_a)
        return_book(loan=loan_b)

        login_as_student(client, member_a)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["count"] == 1
        assert response.data["results"][0]["memberId"] == member_a.member_id

    def test_staff_cannot_access_student_fines_endpoint(self, settings_obj, client):
        from apps.accounts.models import User

        User.objects.create_user(username="staff1", password="pass1234", name="staff1", role=Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/student/fines/").status_code == 403

    def test_student_can_renew_own_loan(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data

        login_as_student(client, member)
        response = client.post(f"/api/student/loans/{loan.id}/renew/")
        assert response.status_code == 200
        assert response.data["renewalCount"] == 1

    def test_student_cannot_renew_another_members_loan(self, settings_obj, make_member, make_book, client):
        member_a = make_member()
        member_b = make_member()
        book = make_book()
        loan = issue_book(member=member_a, book=book).data

        login_as_student(client, member_b)
        response = client.post(f"/api/student/loans/{loan.id}/renew/")
        assert response.status_code == 404

    def test_staff_cannot_access_student_endpoints(self, settings_obj, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        response = client.get("/api/student/loans/")
        assert response.status_code == 403

    def test_student_can_fetch_own_profile(self, settings_obj, make_member, client):
        member = make_member()
        login_as_student(client, member)
        response = client.get("/api/student/profile/")
        assert response.status_code == 200
        assert response.data["memberId"] == member.member_id
        assert response.data["name"] == member.name

    def test_staff_cannot_access_student_profile_endpoint(self, settings_obj, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/student/profile/").status_code == 403

    def test_auth_me_reports_the_students_own_memberId_not_its_database_pk(
        self, settings_obj, make_member, client
    ):
        """Regression test: UserSerializer.memberId used to be a
        PrimaryKeyRelatedField, returning the Member's database id instead
        of its business member_id string — breaking the frontend's
        getByMemberId() lookup for every student."""
        member = make_member()
        login_as_student(client, member)
        response = client.get("/api/auth/me/")
        assert response.status_code == 200
        assert response.data["memberId"] == member.member_id


class TestStudentFinesAccrual:
    def test_on_time_zero_accruing(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate()
        loan.save(update_fields=["due_date"])

        login_as_student(client, member)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["unpaidTotal"] == Decimal("0.00")
        assert response.data["accruingTotal"] == Decimal("0.00")
        assert response.data["grandTotal"] == Decimal("0.00")
        assert len(response.data["lines"]) == 0

    def test_one_day_late(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=1)
        loan.save(update_fields=["due_date"])

        login_as_student(client, member)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["unpaidTotal"] == Decimal("0.00")
        assert response.data["accruingTotal"] == Decimal("2.00")
        assert response.data["grandTotal"] == Decimal("2.00")
        assert len(response.data["lines"]) == 1
        line = response.data["lines"][0]
        assert line["status"] == "accruing"
        assert line["isAccruing"] is True
        assert line["overdueDays"] == 1
        assert line["amount"] == Decimal("2.00")

    def test_three_days_at_rs_2_is_rs_6(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=3)
        loan.save(update_fields=["due_date"])

        login_as_student(client, member)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["accruingTotal"] == Decimal("6.00")
        assert response.data["grandTotal"] == Decimal("6.00")
        assert len(response.data["lines"]) == 1
        line = response.data["lines"][0]
        assert line["overdueDays"] == 3
        assert line["amount"] == Decimal("6.00")
        assert line["status"] == "accruing"

    def test_the_cap_at_max_fine_per_book(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=100)
        loan.save(update_fields=["due_date"])

        login_as_student(client, member)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["accruingTotal"] == Decimal("100.00")
        assert response.data["grandTotal"] == Decimal("100.00")
        assert response.data["lines"][0]["amount"] == Decimal("100.00")

    def test_paid_plus_unpaid_mix(self, settings_obj, make_member, make_book, client):
        from ..services import return_book

        member = make_member()
        # 1. Returned late book -> pending fine (unpaid)
        book_unpaid = make_book()
        loan_unpaid = issue_book(member=member, book=book_unpaid).data
        loan_unpaid.due_date = timezone.localdate() - timedelta(days=5)
        loan_unpaid.save(update_fields=["due_date"])
        return_book(loan=loan_unpaid)  # 5 days * Rs 2 = Rs 10 pending fine

        # 2. Returned late book -> collected fine (paid)
        book_paid = make_book()
        loan_paid = issue_book(member=member, book=book_paid).data
        loan_paid.due_date = timezone.localdate() - timedelta(days=7)
        loan_paid.save(update_fields=["due_date"])
        return_book(loan=loan_paid)  # 7 days * Rs 2 = Rs 14 fine
        loan_paid.refresh_from_db()
        loan_paid.fine.status = FineStatus.COLLECTED
        loan_paid.fine.save(update_fields=["status"])

        # 3. Active overdue loan -> accruing fine
        book_active = make_book()
        loan_active = issue_book(member=member, book=book_active).data
        loan_active.due_date = timezone.localdate() - timedelta(days=2)
        loan_active.save(update_fields=["due_date"])  # 2 days * Rs 2 = Rs 4 accruing

        login_as_student(client, member)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["unpaidTotal"] == Decimal("10.00")
        assert response.data["accruingTotal"] == Decimal("4.00")
        assert response.data["grandTotal"] == Decimal("14.00")
        assert len(response.data["lines"]) == 3
        statuses = [l["status"] for l in response.data["lines"]]
        assert "accruing" in statuses
        assert FineStatus.PENDING in statuses
        assert FineStatus.COLLECTED in statuses

    def test_no_double_count_when_pending_fine_exists(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        # Active overdue loan: 3 days overdue at Rs 2 = Rs 6 gross
        loan.due_date = timezone.localdate() - timedelta(days=3)
        loan.save(update_fields=["due_date"])

        # Stored pending fine of Rs 4 exists for this loan
        Fine.objects.create(
            loan=loan,
            overdue_days=2,
            amount=Decimal("4.00"),
            status=FineStatus.PENDING,
            reason="Partial or pre-existing fine",
        )

        login_as_student(client, member)
        response = client.get("/api/student/fines/")
        assert response.status_code == 200
        assert response.data["unpaidTotal"] == Decimal("4.00")
        assert response.data["accruingTotal"] == Decimal("2.00")
        assert response.data["grandTotal"] == Decimal("6.00")

        # Now test when pending fine already covers gross fine (e.g. Rs 6)
        loan.fine.amount = Decimal("6.00")
        loan.fine.save(update_fields=["amount"])

        response2 = client.get("/api/student/fines/")
        assert response2.status_code == 200
        assert response2.data["unpaidTotal"] == Decimal("6.00")
        assert response2.data["accruingTotal"] == Decimal("0.00")
        assert response2.data["grandTotal"] == Decimal("6.00")

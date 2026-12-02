"""
Read-only aggregation endpoints — no models of its own, just queries across
catalogue/members/circulation. Gated by Module.REPORTS, which the frontend's
matrix grants only to admin/librarian/principal (staff has no `reports` entry
at all)."""
from datetime import date
from decimal import Decimal

from django.db.models import (
    Case,
    CharField,
    Count,
    DecimalField,
    ExpressionWrapper,
    F,
    Q,
    Sum,
    Value,
    When,
)
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalogue.models import Book, BookCategory, BookCopy, CopyStatus
from apps.catalogue.serializers import BookSerializer
from apps.circulation.models import BookRequest, BookRequestStatus, Fine, FineStatus, Loan, LoanStatus
from apps.core.choices import Module
from apps.core.pagination import DefaultPagination
from apps.core.permissions import HasModulePermission
from apps.journals.models import Journal, JournalPublishStatus
from apps.members.models import Member, MemberStatus


def serialize_journal_as_book(journal):
    is_pub = journal.publish_status == JournalPublishStatus.PUBLISHED
    return {
        "id": str(journal.id),
        "accessionNumber": f"JRN-{str(journal.id)[:8].upper()}",
        "title": journal.title,
        "author": journal.author,
        "category": "Journals and Magazines",
        "classification": journal.classification or "Journals",
        "department": None,
        "dateOfPurchase": None,
        "price": 0,
        "subject": "Periodical / Journal",
        "isbn": None,
        "publisher": None,
        "edition": None,
        "totalCopies": 1,
        "availableCopies": 1 if is_pub else 0,
        "shelfLocation": "Digital Library",
        "status": journal.publish_status,
        "libraryUseOnly": False,
        "isRetired": False,
        "coverImage": None,
        "acquisitionDate": journal.uploaded_at.date() if journal.uploaded_at else None,
        "acquisitionSource": "Digital Upload",
        "addedDate": journal.uploaded_at.date() if journal.uploaded_at else None,
    }



def get_classification_expression():
    return Case(
        When(
            Q(category="Journals and Magazines") | Q(classification__in=["Journals", "CurrentAffairs", "Current Affairs"]),
            then=Value("Journals & Magazines"),
        ),
        When(
            Q(category="Science") | Q(classification__in=["Science", "Stream - Science"]),
            then=Value("Science"),
        ),
        When(Q(category="Commerce") | Q(classification="Commerce"), then=Value("Commerce")),
        When(
            Q(category="Arts") | Q(classification__in=["Arts", "Stream - Arts"]),
            then=Value("Arts"),
        ),
        When(
            Q(department__icontains="physics")
            | Q(department__icontains="chemistry")
            | Q(department__icontains="math")
            | Q(department__icontains="botan")
            | Q(department__icontains="zool"),
            then=Value("Science"),
        ),
        When(
            Q(department__icontains="commerce")
            | Q(department__icontains="computer")
            | Q(department__icontains="account")
            | Q(department__icontains="finance"),
            then=Value("Commerce"),
        ),
        When(
            Q(department__icontains="history")
            | Q(department__icontains="politi")
            | Q(department__icontains="odia")
            | Q(department__icontains="english")
            | Q(department__icontains="philos")
            | Q(department__icontains="sanskrit")
            | Q(department__icontains="socio")
            | Q(department__icontains="educat"),
            then=Value("Arts"),
        ),
        default=Value("Science"),
        output_field=CharField(),
    )


class _ReportsBaseView(APIView):
    permission_module = Module.REPORTS
    permission_classes = [HasModulePermission]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        from apps.circulation.services import expire_requests_sweep, expire_reservations_sweep

        expire_requests_sweep()
        expire_reservations_sweep()


class DashboardTotalsView(_ReportsBaseView):
    def get(self, request):
        from apps.circulation.services import get_accruing_fines

        today = timezone.localdate()
        base_qs = Book.objects.filter(is_retired=False, library_use_only=False)
        journal_count = Journal.objects.count()
        total_book_titles = base_qs.count() + journal_count
        total_book_copies = (
            base_qs.aggregate(total=Sum("total_copies"))["total"] or 0
        ) + journal_count
        _, accruing_total = get_accruing_fines()
        stored_pending = (
            Fine.objects.filter(status=FineStatus.PENDING).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        )
        pending_fines_total = float(stored_pending + accruing_total)
        return Response(
            {
                "totalBookTitles": total_book_titles,
                "totalBookCopies": total_book_copies,
                "activeMembers": Member.objects.filter(status=MemberStatus.ACTIVE).count(),
                "activeLoans": Loan.objects.filter(status=LoanStatus.ACTIVE).count(),
                "overdueLoans": Loan.objects.filter(status=LoanStatus.ACTIVE, due_date__lt=today).count(),
                "pendingFinesTotal": pending_fines_total,
                "pendingRequests": BookRequest.objects.filter(status=BookRequestStatus.PENDING).count(),
            }
        )


class CategoryDistributionView(_ReportsBaseView):
    def get(self, request):
        qs = Book.objects.filter(is_retired=False, library_use_only=False)
        counts = {
            row["category"]: row["count"]
            for row in qs.values("category").annotate(count=Count("id"))
        }
        journal_count = Journal.objects.count()
        counts["Journals and Magazines"] = counts.get("Journals and Magazines", 0) + journal_count

        ordered_categories = list(BookCategory.values)
        for cat in counts:
            if cat not in ordered_categories:
                ordered_categories.append(cat)
        return Response([{"category": cat, "count": counts.get(cat, 0)} for cat in ordered_categories])



class DepartmentUsageView(_ReportsBaseView):
    def get(self, request):
        rows = (
            Loan.objects.values("member__department")
            .annotate(count=Count("id"))
            .order_by("member__department")
        )
        return Response([{"department": row["member__department"], "count": row["count"]} for row in rows])


def _month_start(d: date, months_back: int) -> date:
    year, month = d.year, d.month - months_back
    while month <= 0:
        month += 12
        year -= 1
    return date(year, month, 1)


def _next_month_start(d: date) -> date:
    if d.month == 12:
        return date(d.year + 1, 1, 1)
    return date(d.year, d.month + 1, 1)


class MonthlyCirculationView(_ReportsBaseView):
    def get(self, request):
        try:
            months = max(1, min(24, int(request.query_params.get("months", "6"))))
        except ValueError:
            months = 6

        current_month_start = timezone.localdate().replace(day=1)
        results = []
        for offset in range(months - 1, -1, -1):
            start = _month_start(current_month_start, offset)
            end = _next_month_start(start)
            results.append(
                {
                    "month": start.strftime("%Y-%m"),
                    "issued": Loan.objects.filter(issue_date__gte=start, issue_date__lt=end).count(),
                    "returned": Loan.objects.filter(return_date__gte=start, return_date__lt=end).count(),
                }
            )
        return Response(results)


class OverdueSummaryView(_ReportsBaseView):
    def get(self, request):
        today = timezone.localdate()
        buckets = {"1-7": 0, "8-14": 0, "15-30": 0, "31+": 0}
        for loan in Loan.objects.filter(status=LoanStatus.ACTIVE, due_date__lt=today).only("due_date"):
            days = (today - loan.due_date).days
            if days <= 7:
                buckets["1-7"] += 1
            elif days <= 14:
                buckets["8-14"] += 1
            elif days <= 30:
                buckets["15-30"] += 1
            else:
                buckets["31+"] += 1
        return Response([{"range": key, "count": value} for key, value in buckets.items()])


class ActivityFeedView(_ReportsBaseView):
    """Server-side replica of src/utils/activity.ts's getRecentActivities():
    merges recent events from several tables, sorted by date, capped."""

    def get(self, request):
        try:
            limit = max(1, min(200, int(request.query_params.get("limit", "50"))))
        except ValueError:
            limit = 50

        events = []
        for loan in Loan.objects.select_related("member", "book").order_by("-issue_date")[:limit]:
            events.append(
                {
                    "type": "LOAN_ISSUED",
                    "message": f'"{loan.book.title}" issued to {loan.member.name}',
                    "date": loan.issue_date,
                }
            )
        for loan in (
            Loan.objects.filter(status=LoanStatus.RETURNED)
            .select_related("member", "book")
            .order_by("-return_date")[:limit]
        ):
            events.append(
                {
                    "type": "LOAN_RETURNED",
                    "message": f'"{loan.book.title}" returned by {loan.member.name}',
                    "date": loan.return_date,
                }
            )
        for fine in (
            Fine.objects.filter(status=FineStatus.COLLECTED)
            .select_related("loan__member")
            .order_by("-collected_date")[:limit]
        ):
            events.append(
                {
                    "type": "FINE_COLLECTED",
                    "message": f"Fine of Rs. {fine.amount} collected from {fine.loan.member.name}",
                    "date": fine.collected_date.date() if fine.collected_date else None,
                }
            )
        for member in Member.objects.order_by("-join_date")[:limit]:
            events.append(
                {"type": "MEMBER_JOINED", "message": f"{member.name} joined the library", "date": member.join_date}
            )
        for book in Book.objects.order_by("-added_date")[:limit]:
            events.append(
                {"type": "BOOK_ADDED", "message": f'"{book.title}" added to the catalogue', "date": book.added_date}
            )

        events = sorted((e for e in events if e["date"] is not None), key=lambda e: e["date"], reverse=True)
        return Response(events[:limit])


class HoldingsSummaryView(_ReportsBaseView):
    def get(self, request):
        department = request.query_params.get("department", "").strip()

        base_qs = Book.objects.filter(is_retired=False, library_use_only=False)
        if department:
            base_qs = base_qs.filter(department__iexact=department)

        val_expr = ExpressionWrapper(
            F("price") * F("total_copies"), output_field=DecimalField(max_digits=14, decimal_places=2)
        )
        base_qs = base_qs.annotate(valuation=val_expr)

        # Overall totals
        overall_agg = base_qs.aggregate(
            titles=Count("id"),
            total_copies=Sum("total_copies"),
            total_valuation=Sum("valuation"),
        )
        overall_titles = overall_agg["titles"] or 0
        overall_copies = overall_agg["total_copies"] or 0
        overall_val = float(overall_agg["total_valuation"] or 0)
        overall_avail = BookCopy.objects.filter(book__in=base_qs, status=CopyStatus.AVAILABLE).count()
        overall_lost = BookCopy.objects.filter(
            book__in=base_qs, status__in=[CopyStatus.LOST, CopyStatus.DAMAGED, CopyStatus.WITHDRAWN]
        ).count()
        overall_issued = BookCopy.objects.filter(book__in=base_qs, status=CopyStatus.ISSUED).count()
        overall_held = BookCopy.objects.filter(book__in=base_qs, status=CopyStatus.HELD).count()

        journal_titles = 0
        journal_avail = 0
        if not department:
            journal_titles = Journal.objects.count()
            journal_avail = Journal.objects.filter(publish_status=JournalPublishStatus.PUBLISHED).count()

        overall_titles += journal_titles
        overall_copies += journal_titles
        overall_avail += journal_avail

        overall_avg = round(overall_val / overall_copies, 2) if overall_copies else 0
        overall_rate = f"{round((overall_issued / overall_copies) * 100, 1):.1f}" if overall_copies else "0.0"

        # By classification
        annotated_qs = base_qs.annotate(official_classification=get_classification_expression())
        class_rows = (
            annotated_qs.values("official_classification")
            .annotate(
                titles=Count("id"),
                total_copies=Sum("total_copies"),
                total_valuation=Sum("valuation"),
            )
            .order_by("official_classification")
        )

        class_dict = {row["official_classification"]: row for row in class_rows}
        categories = ["Arts", "Commerce", "Science", "Journals & Magazines"]
        by_class = []

        for cat in categories:
            row = class_dict.get(cat, {"titles": 0, "total_copies": 0, "total_valuation": 0})
            titles = row["titles"] or 0
            t_copies = row["total_copies"] or 0
            val = float(row["total_valuation"] or 0)
            cat_books = annotated_qs.filter(official_classification=cat)
            avail = BookCopy.objects.filter(book__in=cat_books, status=CopyStatus.AVAILABLE).count()
            lost = BookCopy.objects.filter(
                book__in=cat_books,
                status__in=[CopyStatus.LOST, CopyStatus.DAMAGED, CopyStatus.WITHDRAWN],
            ).count()
            issued = BookCopy.objects.filter(book__in=cat_books, status=CopyStatus.ISSUED).count()
            held = BookCopy.objects.filter(book__in=cat_books, status=CopyStatus.HELD).count()

            if cat == "Journals & Magazines" and not department:
                titles += journal_titles
                t_copies += journal_titles
                avail += journal_avail

            avg = round(val / t_copies, 2) if t_copies else 0
            rate = f"{round((issued / t_copies) * 100, 1):.1f}" if t_copies else "0.0"

            by_class.append(
                {
                    "classification": cat,
                    "titles": titles,
                    "totalCopies": t_copies,
                    "availableCopies": avail,
                    "issuedCopies": issued,
                    "heldCopies": held,
                    "lostDamagedCount": lost,
                    "totalValuation": val,
                    "avgPrice": avg,
                    "utilizationRate": rate,
                }
            )

        return Response(
            {
                "overall": {
                    "titles": overall_titles,
                    "totalCopies": overall_copies,
                    "availableCopies": overall_avail,
                    "issuedCopies": overall_issued,
                    "heldCopies": overall_held,
                    "lostDamagedCount": overall_lost,
                    "totalValuation": overall_val,
                    "avgPrice": overall_avg,
                    "utilizationRate": overall_rate,
                },
                "byClassification": by_class,
            }
        )


class DepartmentHoldingsView(_ReportsBaseView):
    def get(self, request):
        qs = (
            Book.objects.filter(is_retired=False, library_use_only=False)
            .exclude(department__isnull=True)
            .exclude(department="")
        )
        rows = (
            qs.values("department")
            .annotate(
                titles=Count("id"),
                total_copies=Sum("total_copies"),
            )
            .order_by("department")
        )
        results = []
        for row in rows:
            dept = row["department"]
            t_copies = row["total_copies"] or 0
            avail = BookCopy.objects.filter(
                book__department=dept,
                book__is_retired=False,
                book__library_use_only=False,
                status=CopyStatus.AVAILABLE,
            ).count()
            issued = BookCopy.objects.filter(
                book__department=dept,
                book__is_retired=False,
                book__library_use_only=False,
                status=CopyStatus.ISSUED,
            ).count()
            held = BookCopy.objects.filter(
                book__department=dept,
                book__is_retired=False,
                book__library_use_only=False,
                status=CopyStatus.HELD,
            ).count()
            results.append(
                {
                    "department": dept,
                    "titles": row["titles"],
                    "totalCopies": t_copies,
                    "availableCopies": avail,
                    "issuedCopies": issued,
                    "heldCopies": held,
                }
            )
        return Response(results)


class AssetValuationView(_ReportsBaseView):
    def get(self, request):
        department = request.query_params.get("department", "").strip()
        qs = Book.objects.filter(is_retired=False, library_use_only=False)
        if department:
            qs = qs.filter(department__iexact=department)

        val_expr = ExpressionWrapper(
            F("price") * F("total_copies"), output_field=DecimalField(max_digits=14, decimal_places=2)
        )
        qs = qs.annotate(valuation=val_expr)

        total_asset_value = float(qs.aggregate(total=Sum("valuation"))["total"] or 0)

        rows = (
            qs.values("category")
            .annotate(
                titles=Count("id"),
                total_copies=Sum("total_copies"),
                val=Sum("valuation"),
            )
            .order_by("category")
        )
        items = []
        for r in rows:
            t_copies = r["total_copies"] or 0
            val = float(r["val"] or 0)
            avg = round(val / t_copies, 2) if t_copies else 0
            items.append(
                {
                    "category": r["category"],
                    "titles": r["titles"],
                    "totalCopies": t_copies,
                    "avgPrice": avg,
                    "totalValue": val,
                }
            )
        return Response(
            {
                "totalAssetValue": total_asset_value,
                "items": items,
            }
        )


class ReportsBooksPageView(_ReportsBaseView):
    pagination_class = DefaultPagination

    def get(self, request):
        view_type = request.query_params.get("view", "available").strip()
        classification = request.query_params.get("classification", "").strip()
        department = request.query_params.get("department", "").strip()
        search = request.query_params.get("search", "").strip()
        sort_param = request.query_params.get("sort", "").strip().lower()
        order_param = request.query_params.get("order", "asc").strip().lower()

        qs = Book.objects.with_availability().filter(is_retired=False, library_use_only=False)

        if view_type == "available":
            qs = qs.filter(copies__status=CopyStatus.AVAILABLE).distinct()

        if department:
            qs = qs.filter(department__iexact=department)


        if classification == "Journals & Magazines":
            if search:
                qs = qs.filter(
                    Q(title__icontains=search)
                    | Q(author__icontains=search)
                    | Q(accession_number__icontains=search)
                    | Q(isbn__icontains=search)
                    | Q(department__icontains=search)
                )
            annotated_qs = qs.annotate(official_classification=get_classification_expression())
            phys_qs = annotated_qs.filter(official_classification="Journals & Magazines")
            physical_books_data = BookSerializer(phys_qs, many=True).data if phys_qs.exists() else []

            journal_items = []
            if not department:
                j_qs = Journal.objects.all()
                if view_type == "available":
                    j_qs = j_qs.filter(publish_status=JournalPublishStatus.PUBLISHED)
                if search:
                    j_qs = j_qs.filter(
                        Q(title__icontains=search)
                        | Q(author__icontains=search)
                        | Q(description__icontains=search)
                    )
                journal_items = [serialize_journal_as_book(j) for j in j_qs]

            combined = physical_books_data + journal_items

            reverse_order = order_param == "desc"
            key_field = "accessionNumber"
            if sort_param in ["book title", "title"]:
                key_field = "title"
            elif sort_param in ["author"]:
                key_field = "author"
            elif sort_param in ["price"]:
                key_field = "price"
            elif sort_param in ["available copies", "available / total", "available"]:
                key_field = "availableCopies"
            elif sort_param in ["total copies", "total"]:
                key_field = "totalCopies"

            combined.sort(
                key=lambda x: (
                    x.get(key_field) is None,
                    str(x.get(key_field) or "").lower()
                    if isinstance(x.get(key_field), str)
                    else (x.get(key_field) or 0),
                ),
                reverse=reverse_order,
            )

            paginator = DefaultPagination()
            page = paginator.paginate_queryset(combined, request)
            return paginator.get_paginated_response(page)

        if classification and classification != "All":
            annotated_qs = qs.annotate(official_classification=get_classification_expression())
            qs = annotated_qs.filter(official_classification=classification)

        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(author__icontains=search)
                | Q(accession_number__icontains=search)
                | Q(isbn__icontains=search)
                | Q(department__icontains=search)
            )

        if (not classification or classification == "All") and search and not department:
            j_qs = Journal.objects.filter(
                Q(title__icontains=search)
                | Q(author__icontains=search)
                | Q(description__icontains=search)
            )
            if view_type == "available":
                j_qs = j_qs.filter(publish_status=JournalPublishStatus.PUBLISHED)
            if j_qs.exists():
                journal_items = [serialize_journal_as_book(j) for j in j_qs]
                if not qs.exists():
                    paginator = DefaultPagination()
                    page = paginator.paginate_queryset(journal_items, request)
                    return paginator.get_paginated_response(page)
                else:
                    books_data = BookSerializer(qs, many=True).data
                    combined = books_data + journal_items
                    paginator = DefaultPagination()
                    page = paginator.paginate_queryset(combined, request)
                    return paginator.get_paginated_response(page)



        sort_map = {
            "accession no.": "accession_number",
            "accession number": "accession_number",
            "accession": "accession_number",
            "book title": "title",
            "title": "title",
            "author": "author",
            "department": "department",
            "category": "category",
            "price": "price",
            "shelf location": "shelf_location",
            "shelf": "shelf_location",
            "total copies": "total_copies",
            "total": "total_copies",
        }

        if sort_param in ["available copies", "available / total", "available"]:
            qs = qs.annotate(
                avail_copies_count=Count("copies", filter=Q(copies__status=CopyStatus.AVAILABLE))
            )
            order_field = "-avail_copies_count" if order_param == "desc" else "avail_copies_count"
            qs = qs.order_by(order_field, "accession_number")
        elif sort_param in sort_map:
            db_col = sort_map[sort_param]
            order_field = f"-{db_col}" if order_param == "desc" else db_col
            qs = qs.order_by(order_field, "accession_number")
        else:
            qs = qs.order_by("accession_number")

        paginator = DefaultPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = BookSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class UsageReportView(_ReportsBaseView):
    def get(self, request):
        start_str = request.query_params.get("start", "").strip()
        end_str = request.query_params.get("end", "").strip()
        department = request.query_params.get("department", "").strip()

        today = timezone.localdate()
        try:
            start_date = date.fromisoformat(start_str) if start_str else today - timezone.timedelta(days=365)
        except ValueError:
            start_date = today - timezone.timedelta(days=365)

        try:
            end_date = date.fromisoformat(end_str) if end_str else today
        except ValueError:
            end_date = today

        if start_date > end_date:
            start_date, end_date = end_date, start_date

        base_books = Book.objects.with_availability().filter(is_retired=False, library_use_only=False)
        if department:
            base_books = base_books.filter(department__iexact=department)

        total_titles = base_books.count()

        loans_in_window = Loan.objects.filter(
            issue_date__gte=start_date,
            issue_date__lte=end_date,
            book__library_use_only=False,
            book__is_retired=False,
        )
        if department:
            loans_in_window = loans_in_window.filter(member__department__iexact=department)

        total_issues_in_window = loans_in_window.count()

        books_with_usage = base_books.annotate(
            issue_count=Count(
                "loans",
                filter=Q(loans__issue_date__gte=start_date, loans__issue_date__lte=end_date),
                distinct=True,
            )
        )

        circulating_count = books_with_usage.filter(issue_count__gt=0).count()
        zero_circulation_count = max(0, total_titles - circulating_count)

        def _format_book(b):
            return {
                "bookId": str(b.id),
                "accessionNumber": b.accession_number,
                "title": b.title,
                "author": b.author,
                "category": b.category,
                "department": b.department or "-",
                "shelfLocation": b.shelf_location or "-",
                "totalCopies": b.total_copies,
                "availableCopies": b.available_copies,
                "issueCount": b.issue_count,
            }

        most_issued_qs = books_with_usage.order_by("-issue_count", "title")[:100]
        most_issued = [_format_book(b) for b in most_issued_qs]

        least_issued_qs = books_with_usage.order_by("issue_count", "title")[:100]
        least_issued = [_format_book(b) for b in least_issued_qs]

        return Response(
            {
                "start": start_date.isoformat(),
                "end": end_date.isoformat(),
                "totalTitles": total_titles,
                "circulatingCount": circulating_count,
                "zeroCirculationCount": zero_circulation_count,
                "totalIssuesInWindow": total_issues_in_window,
                "mostIssued": most_issued,
                "leastIssued": least_issued,
            }
        )


import csv

from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalogue.models import Book
from apps.core.choices import Action, Module
from apps.core.permissions import HasModulePermission, IsStudent
from apps.librarysettings.models import LibrarySettings
from apps.members.models import Member
from apps.members.serializers import MemberSerializer

from .models import BookRequest, Fine, FineStatus, Loan, LoanStatus, Reservation
from .serializers import (
    BookRequestSerializer,
    CreateBookRequestSerializer,
    CreateReservationSerializer,
    FineSerializer,
    IssueBookRequestSerializer,
    LoanSerializer,
    ReservationSerializer,
    RejectRequestSerializer,
    UpdateLoanSerializer,
    WaiveFineSerializer,
)
from .services import (
    approve_request,
    calculate_fine,
    cancel_book_request,
    cancel_reservation,
    collect_fine,
    create_book_request,
    get_accruing_fines,
    issue_book,
    reject_request,
    renew_loan,
    reserve_book,
    return_book,
    update_loan,
    waive_fine,
)

class _Echo:
    def write(self, value):
        return value


def _lookup_member_and_book(member_id: str, accession_number: str):
    """Returns (member, book, error_response) — error_response is a 404
    Response when either lookup fails, else None."""
    member = (
        Member.objects.filter(member_id=member_id).first()
        or Member.objects.filter(roll_number=member_id).first()
    )
    if not member:
        try:
            member = Member.objects.filter(id=member_id).first()
        except Exception:
            pass
    if not member:
        return None, None, Response({"detail": "Member record not found."}, status=status.HTTP_404_NOT_FOUND)
    book = Book.objects.filter(accession_number=accession_number).first()
    if not book:
        return None, None, Response(
            {"detail": "Book not found for that accession number."}, status=status.HTTP_404_NOT_FOUND
        )
    return member, book, None


class LoanViewSet(viewsets.ReadOnlyModelViewSet):
    """Staff circulation desk: /api/loans/. Issuing/returning/renewing are
    custom actions rather than raw CRUD, since a Loan is never directly
    created or edited by the client — only through these business rules."""

    permission_module = Module.CIRCULATION
    permission_classes = [HasModulePermission]
    permission_action_map = {
        "issue": Action.CREATE,
        "return_loan": Action.EDIT,
        "renew": Action.EDIT,
        "edit_loan": Action.EDIT,
    }
    queryset = Loan.objects.select_related("member", "book", "copy", "fine").all()
    serializer_class = LoanSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if member_id := params.get("memberId"):
            qs = qs.filter(member__member_id=member_id)
        if params.get("overdue") == "true":
            qs = qs.filter(status=LoanStatus.ACTIVE, due_date__lt=timezone.localdate())
        if params.get("issuedToday") == "true":
            qs = qs.filter(issue_date=timezone.localdate())
        return qs

    @action(detail=False, methods=["post"], url_path="issue")
    def issue(self, request):
        serializer = IssueBookRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        member, book, error = _lookup_member_and_book(data["memberId"], data["accessionNumber"])
        if error:
            return error

        result = issue_book(member=member, book=book, copy_barcode=data.get("copyBarcode") or None)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(LoanSerializer(result.data).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch", "put"], url_path="edit")
    def edit_loan(self, request, pk=None):
        loan = self.get_object()
        serializer = UpdateLoanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        result = update_loan(
            loan=loan,
            due_date=data.get("dueDate"),
            copy_barcode=data.get("copyBarcode"),
            accession_number=data.get("accessionNumber"),
        )
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(LoanSerializer(result.data).data)

    @action(detail=True, methods=["post"], url_path="return")
    def return_loan(self, request, pk=None):
        loan = self.get_object()
        result = return_book(loan=loan)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                "loan": LoanSerializer(result.data["loan"]).data,
                "fineAmount": result.data["fineAmount"],
            }
        )

    @action(detail=True, methods=["post"], url_path="renew")
    def renew(self, request, pk=None):
        loan = self.get_object()
        result = renew_loan(loan=loan)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(LoanSerializer(result.data).data)

    @action(detail=False, methods=["get"], url_path="export")
    def export_csv(self, request):
        queryset = self.filter_queryset(self.get_queryset())

        def rows():
            writer = csv.writer(_Echo())
            yield writer.writerow(
                ["Member ID", "Accession No", "Book Title", "Issue Date", "Due Date", "Return Date", "Status"]
            )
            for loan in queryset:
                yield writer.writerow(
                    [
                        loan.member.member_id,
                        loan.book.accession_number,
                        loan.book.title,
                        loan.issue_date,
                        loan.due_date,
                        loan.return_date or "",
                        loan.status,
                    ]
                )

        response = StreamingHttpResponse(rows(), content_type="text/csv")
        response["Content-Disposition"] = "attachment; filename=loans.csv"
        return response


class FineViewSet(viewsets.ReadOnlyModelViewSet):
    permission_module = Module.FINES
    permission_classes = [HasModulePermission]
    permission_action_map = {"collect": Action.EDIT, "waive": Action.EDIT}
    queryset = Fine.objects.select_related("loan__member", "loan__book").all()
    serializer_class = FineSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        qs = super().get_queryset()
        if member_id := self.request.query_params.get("memberId"):
            qs = qs.filter(loan__member__member_id=member_id)
        return qs

    def list(self, request, *args, **kwargs):
        status_param = request.query_params.get("status")
        member_id = request.query_params.get("memberId")

        if status_param in [FineStatus.COLLECTED, FineStatus.WAIVED]:
            accruing_lines = []
        else:
            accruing_lines, _ = get_accruing_fines(member_id=member_id)

        if status_param == "accruing":
            all_lines = accruing_lines
        else:
            queryset = self.filter_queryset(self.get_queryset())
            stored_data = FineSerializer(queryset, many=True).data
            for item in stored_data:
                item["isAccruing"] = False
            all_lines = accruing_lines + list(stored_data)

        page = self.paginate_queryset(all_lines)
        if page is not None:
            return self.get_paginated_response(page)
        return Response(all_lines)

    def retrieve(self, request, pk=None, *args, **kwargs):
        if str(pk).startswith("accruing-"):
            loan_id = str(pk).removeprefix("accruing-")
            loan = get_object_or_404(
                Loan.objects.select_related("book", "member", "fine"),
                id=loan_id,
                status=LoanStatus.ACTIVE,
            )
            settings = LibrarySettings.load()
            today = timezone.localdate()
            if today <= loan.due_date:
                return Response({"detail": "This loan is not overdue."}, status=status.HTTP_404_NOT_FOUND)
            overdue_days = (today - loan.due_date).days
            gross = min(Decimal(overdue_days) * settings.fine_per_day, settings.max_fine_per_book)
            pending_stored = Decimal("0.00")
            try:
                if loan.fine and loan.fine.status == FineStatus.PENDING:
                    pending_stored = loan.fine.amount
            except ObjectDoesNotExist:
                pass
            accruing = max(Decimal("0.00"), gross - pending_stored)
            data = {
                "id": f"accruing-{loan.id}",
                "loanId": str(loan.id),
                "memberId": loan.member.member_id,
                "memberName": loan.member.name,
                "bookTitle": loan.book.title,
                "overdueDays": overdue_days,
                "amount": accruing,
                "reason": "Accruing overdue fine",
                "status": "accruing",
                "isAccruing": True,
                "createdDate": loan.due_date.isoformat(),
                "collectedDate": None,
            }
            return Response(data)
        return super().retrieve(request, pk, *args, **kwargs)

    @action(detail=True, methods=["post"], url_path="collect")
    def collect(self, request, pk=None):
        if str(pk).startswith("accruing-"):
            loan_id = str(pk).removeprefix("accruing-")
            loan = get_object_or_404(
                Loan.objects.select_related("book", "member"),
                id=loan_id,
            )
            settings = LibrarySettings.load()
            today = timezone.localdate()
            overdue_days, amount = calculate_fine(loan.due_date, settings, today)
            fine = Fine.objects.filter(loan=loan).first()
            if fine:
                if fine.status == FineStatus.PENDING:
                    fine.overdue_days = overdue_days
                    fine.amount = amount
                    fine.save(update_fields=["overdue_days", "amount"])
            else:
                fine = Fine.objects.create(
                    loan=loan,
                    overdue_days=overdue_days,
                    amount=amount,
                    status=FineStatus.PENDING,
                )
        else:
            fine = self.get_object()

        result = collect_fine(fine=fine)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(FineSerializer(result.data).data)

    @action(detail=True, methods=["post"], url_path="waive")
    def waive(self, request, pk=None):
        serializer = WaiveFineSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if str(pk).startswith("accruing-"):
            loan_id = str(pk).removeprefix("accruing-")
            loan = get_object_or_404(
                Loan.objects.select_related("book", "member"),
                id=loan_id,
            )
            settings = LibrarySettings.load()
            today = timezone.localdate()
            overdue_days, amount = calculate_fine(loan.due_date, settings, today)
            fine = Fine.objects.filter(loan=loan).first()
            if fine:
                if fine.status == FineStatus.PENDING:
                    fine.overdue_days = overdue_days
                    fine.amount = amount
                    fine.save(update_fields=["overdue_days", "amount"])
            else:
                fine = Fine.objects.create(
                    loan=loan,
                    overdue_days=overdue_days,
                    amount=amount,
                    status=FineStatus.PENDING,
                )
        else:
            fine = self.get_object()

        result = waive_fine(fine=fine, reason=serializer.validated_data["reason"])
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(FineSerializer(result.data).data)

    @action(detail=False, methods=["get"], url_path="totals")
    def totals(self, request):
        from django.db.models import Sum

        qs = self.filter_queryset(self.get_queryset())
        member_id = request.query_params.get("memberId")
        totals = {
            choice.lower(): qs.filter(status=choice).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
            for choice in FineStatus.values
        }
        _, accruing_total = get_accruing_fines(member_id=member_id)
        totals["accruing"] = accruing_total
        totals["pending"] = totals["pending"] + accruing_total
        return Response(totals)

    @action(detail=False, methods=["get"], url_path="export")
    def export_csv(self, request):
        queryset = self.filter_queryset(self.get_queryset())
        status_param = request.query_params.get("status")
        member_id = request.query_params.get("memberId")
        if status_param in [FineStatus.COLLECTED, FineStatus.WAIVED]:
            accruing_lines = []
        else:
            accruing_lines, _ = get_accruing_fines(member_id=member_id)

        def rows():
            writer = csv.writer(_Echo())
            yield writer.writerow(["Member ID", "Member Name", "Book Title", "Overdue Days", "Amount", "Status"])
            for line in accruing_lines:
                yield writer.writerow(
                    [
                        line["memberId"],
                        line["memberName"],
                        line["bookTitle"],
                        line["overdueDays"],
                        line["amount"],
                        line["status"],
                    ]
                )
            if status_param != "accruing":
                for fine in queryset:
                    yield writer.writerow(
                        [
                            fine.loan.member.member_id,
                            fine.loan.member.name,
                            fine.loan.book.title,
                            fine.overdue_days,
                            fine.amount,
                            fine.status,
                        ]
                    )

        response = StreamingHttpResponse(rows(), content_type="text/csv")
        response["Content-Disposition"] = "attachment; filename=fines.csv"
        return response


class ReservationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Staff desk view: /api/reservations/. Staff has reservations:[view,
    create, edit] per the matrix, so desk-assisted reserve/cancel is allowed
    here (e.g. a phoned-in reservation request)."""

    permission_module = Module.RESERVATIONS
    permission_classes = [HasModulePermission]
    permission_action_map = {"cancel": Action.EDIT}
    queryset = Reservation.objects.select_related("member", "book").all()
    serializer_class = ReservationSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if member_id := params.get("memberId"):
            qs = qs.filter(member__member_id=member_id)
        if accession_number := params.get("accessionNumber"):
            qs = qs.filter(book__accession_number=accession_number)
        return qs

    def create(self, request, *args, **kwargs):
        serializer = CreateReservationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        member, book, error = _lookup_member_and_book(data["memberId"], data["accessionNumber"])
        if error:
            return error
        result = reserve_book(member=member, book=book)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(ReservationSerializer(result.data).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        reservation = self.get_object()
        result = cancel_reservation(reservation=reservation)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(ReservationSerializer(result.data).data)


class BookRequestViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Staff review queue: /api/requests/ — list/retrieve plus approve/reject.
    Students submit and cancel their own requests via the student-facing
    StudentBookRequestViewSet below instead, since the frontend's permission
    matrix gives the `student` role no module grants at all."""

    permission_module = Module.CIRCULATION
    permission_classes = [HasModulePermission]
    permission_action_map = {"approve": Action.EDIT, "reject": Action.EDIT}
    queryset = BookRequest.objects.select_related("member", "book", "held_copy").all()
    serializer_class = BookRequestSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        qs = super().get_queryset()
        if member_id := self.request.query_params.get("memberId"):
            qs = qs.filter(member__member_id=member_id)
        return qs

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        book_request = self.get_object()
        result = approve_request(book_request=book_request)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(BookRequestSerializer(result.data).data)

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        book_request = self.get_object()
        serializer = RejectRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = reject_request(book_request=book_request, reason=serializer.validated_data.get("reason"))
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(BookRequestSerializer(result.data).data)


# --- Student self-service (no module permission matrix — see IsStudent) ----


class StudentOwnedQuerysetMixin:
    permission_classes = [IsStudent]

    def get_member(self):
        return self.request.user.member

    def get_queryset(self):
        member = self.get_member()
        if member is None:
            return self.queryset.none()
        return self.queryset.filter(member=member)


class StudentLoanViewSet(
    StudentOwnedQuerysetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """GET /api/student/loans/ — the authenticated student's own loan
    history, plus self-service renewal of their own active loans."""

    queryset = Loan.objects.select_related("book", "copy", "fine").all()
    serializer_class = LoanSerializer

    @action(detail=True, methods=["post"], url_path="renew")
    def renew(self, request, pk=None):
        loan = self.get_object()  # already scoped to request.user.member by get_queryset
        result = renew_loan(loan=loan)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(LoanSerializer(result.data).data)


class StudentFineViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """GET /api/student/fines/ — the authenticated student's own fines.
    Fine has no direct `member` FK (it's reached via `loan.member`), so this
    doesn't reuse StudentOwnedQuerysetMixin's generic filter."""

    permission_classes = [IsStudent]
    queryset = Fine.objects.select_related("loan__member", "loan__book").all()
    serializer_class = FineSerializer

    def get_queryset(self):
        member = getattr(self.request.user, "member", None)
        if member is None:
            return self.queryset.none()
        return self.queryset.filter(loan__member=member)

    def list(self, request, *args, **kwargs):
        member = getattr(request.user, "member", None)
        if member is None:
            return Response({
                "count": 0,
                "next": None,
                "previous": None,
                "unpaidTotal": Decimal("0.00"),
                "accruingTotal": Decimal("0.00"),
                "grandTotal": Decimal("0.00"),
                "unpaid_total": Decimal("0.00"),
                "accruing_total": Decimal("0.00"),
                "grand_total": Decimal("0.00"),
                "lines": [],
                "results": [],
            })

        stored_fines = list(self.get_queryset().order_by("-created_date"))
        stored_lines = FineSerializer(stored_fines, many=True).data
        for item in stored_lines:
            item["isAccruing"] = False

        unpaid_total = sum(
            (f.amount for f in stored_fines if f.status == FineStatus.PENDING),
            Decimal("0.00"),
        )

        accruing_lines, accruing_total = get_accruing_fines(member=member)

        grand_total = unpaid_total + accruing_total
        all_lines = accruing_lines + stored_lines

        return Response({
            "count": len(all_lines),
            "next": None,
            "previous": None,
            "unpaidTotal": unpaid_total,
            "accruingTotal": accruing_total,
            "grandTotal": grand_total,
            "unpaid_total": unpaid_total,
            "accruing_total": accruing_total,
            "grand_total": grand_total,
            "lines": all_lines,
            "results": all_lines,
        })


class StudentReservationViewSet(
    StudentOwnedQuerysetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = Reservation.objects.select_related("book").all()
    serializer_class = ReservationSerializer

    def create(self, request, *args, **kwargs):
        member = self.get_member()
        if member is None:
            return Response({"detail": "This account is not linked to a member record."}, status=400)
        serializer = CreateReservationSerializer(data={**request.data, "memberId": member.member_id})
        serializer.is_valid(raise_exception=True)
        book = Book.objects.filter(accession_number=serializer.validated_data["accessionNumber"]).first()
        if not book:
            return Response({"detail": "Book not found for that accession number."}, status=404)
        result = reserve_book(member=member, book=book)
        if not result.ok:
            return Response({"detail": result.error}, status=400)
        return Response(ReservationSerializer(result.data).data, status=201)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        reservation = self.get_object()
        result = cancel_reservation(reservation=reservation)
        if not result.ok:
            return Response({"detail": result.error}, status=400)
        return Response(ReservationSerializer(result.data).data)


class StudentBookRequestViewSet(
    StudentOwnedQuerysetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    queryset = BookRequest.objects.select_related("book", "held_copy").all()
    serializer_class = BookRequestSerializer

    def create(self, request, *args, **kwargs):
        member = self.get_member()
        if member is None:
            return Response({"detail": "This account is not linked to a member record."}, status=400)
        serializer = CreateBookRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        book = Book.objects.filter(accession_number=serializer.validated_data["accessionNumber"]).first()
        if not book:
            return Response({"detail": "Book not found for that accession number."}, status=404)
        result = create_book_request(member=member, book=book)
        if not result.ok:
            return Response({"detail": result.error}, status=400)
        return Response(BookRequestSerializer(result.data).data, status=201)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        book_request = self.get_object()
        result = cancel_book_request(book_request=book_request)
        if not result.ok:
            return Response({"detail": result.error}, status=400)
        return Response(BookRequestSerializer(result.data).data)


class StudentProfileView(APIView):
    """GET /api/student/profile/ — the authenticated student's own Member
    record. There is no self-service equivalent of GET /api/members/ (that
    list is module-gated to staff), so the frontend's useCurrentMember()
    hook fetches this single record instead of filtering a full list it
    could never have been granted."""

    permission_classes = [IsStudent]

    def get(self, request):
        member = request.user.member
        if member is None:
            return Response({"detail": "This account is not linked to a member record."}, status=404)
        return Response(MemberSerializer(member).data)

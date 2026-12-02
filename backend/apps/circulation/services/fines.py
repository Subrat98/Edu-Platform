from decimal import Decimal
from django.core.exceptions import ObjectDoesNotExist
from django.utils import timezone

from apps.core.results import ServiceResult
from apps.librarysettings.models import LibrarySettings

from ..models import Fine, FineStatus, Loan, LoanStatus


def collect_fine(*, fine: Fine) -> ServiceResult:
    if fine.status != FineStatus.PENDING:
        return ServiceResult.failure("Only pending fines can be collected.")
    fine.status = FineStatus.COLLECTED
    fine.collected_date = timezone.now()
    fine.save(update_fields=["status", "collected_date"])
    return ServiceResult.success(fine)


def waive_fine(*, fine: Fine, reason: str) -> ServiceResult:
    if fine.status != FineStatus.PENDING:
        return ServiceResult.failure("Only pending fines can be waived.")
    if not reason or not reason.strip():
        return ServiceResult.failure("A reason is required to waive a fine.")
    fine.status = FineStatus.WAIVED
    fine.reason = reason.strip()
    fine.save(update_fields=["status", "reason"])
    return ServiceResult.success(fine)


def get_accruing_fines(*, member=None, member_id: str | None = None) -> tuple[list[dict], Decimal]:
    settings = LibrarySettings.load()
    today = timezone.localdate()
    loans = Loan.objects.filter(status=LoanStatus.ACTIVE).select_related("book", "member", "fine")
    if member is not None:
        loans = loans.filter(member=member)
    elif member_id:
        loans = loans.filter(member__member_id=member_id)

    accruing_total = Decimal("0.00")
    accruing_lines = []
    for loan in loans:
        if today <= loan.due_date:
            continue
        overdue_days = (today - loan.due_date).days
        gross = min(Decimal(overdue_days) * settings.fine_per_day, settings.max_fine_per_book)
        pending_stored = Decimal("0.00")
        try:
            if loan.fine and loan.fine.status == FineStatus.PENDING:
                pending_stored = loan.fine.amount
        except ObjectDoesNotExist:
            pass

        accruing = max(Decimal("0.00"), gross - pending_stored)
        if accruing > Decimal("0.00"):
            accruing_total += accruing
            accruing_lines.append({
                "id": f"accruing-{loan.id}",
                "loanId": loan.id,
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
            })
    return accruing_lines, accruing_total


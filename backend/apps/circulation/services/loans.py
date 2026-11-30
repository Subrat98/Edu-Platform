"""
issue_book / return_book / renew_loan, ported 1:1 (including rule *order*,
since order determines which error message surfaces first) from
src/store/loansStore.ts.
"""
from django.db import transaction
from django.utils import timezone

from apps.catalogue.models import Book, BookCopy, CopyStatus
from apps.core.results import ServiceResult
from apps.librarysettings.models import LibrarySettings
from apps.members.models import Member, MemberStatus
from apps.members.services import evaluate_block_status
from apps.notifications.models import NotificationType
from apps.notifications.services import notify_member

from ..models import BookRequest, BookRequestStatus, Loan, LoanStatus, Reservation, ReservationStatus
from .calculators import calculate_due_date, calculate_fine, calculate_renewed_due_date


def _resolve_copy_for_issue(*, book: Book, member: Member, copy_barcode: str | None):
    """Returns a locked BookCopy on success, or a ServiceResult.failure(...)
    on rejection. select_for_update() guards against two concurrent requests
    issuing the same copy — a race the frontend's single-threaded in-memory
    store never had to handle."""
    if copy_barcode:
        copy = BookCopy.objects.select_for_update().filter(barcode=copy_barcode).first()
        if not copy or copy.book_id != book.id:
            return ServiceResult.failure("That barcode does not match this book.")
        if copy.status == CopyStatus.ISSUED:
            return ServiceResult.failure("This copy is already issued to another member.")
        if copy.status in (CopyStatus.LOST, CopyStatus.DAMAGED, CopyStatus.WITHDRAWN):
            return ServiceResult.failure(f"This copy is marked {copy.status} and cannot be issued.")
        if copy.status == CopyStatus.HELD:
            held_for = BookRequest.objects.filter(
                held_copy=copy, status=BookRequestStatus.APPROVED
            ).first()
            if held_for and held_for.member_id != member.id:
                return ServiceResult.failure("This copy is held for another member's approved request.")
        return copy

    # If this member has an approved request holding a copy of this book, prefer that copy
    held_request = (
        BookRequest.objects.select_for_update()
        .filter(book=book, member=member, status=BookRequestStatus.APPROVED, held_copy__isnull=False)
        .first()
    )
    if held_request and held_request.held_copy:
        return held_request.held_copy

    copy = (
        BookCopy.objects.select_for_update()
        .filter(book=book, status=CopyStatus.AVAILABLE)
        .order_by("copy_number")
        .first()
    )
    if not copy:
        return ServiceResult.failure("No copies of this book are currently available.")
    return copy


@transaction.atomic
def issue_book(*, member: Member, book: Book, copy_barcode: str | None = None) -> ServiceResult:
    settings = LibrarySettings.load()

    # FR-ISS-02: member status check.
    if member.status != MemberStatus.ACTIVE:
        return ServiceResult.failure(
            f"Issue rejected: Membership is {member.status.lower()} (membership inactive)."
        )

    # FR-BLOCK-01 / FR-BLOCK-02: auto-blocking and manual override check.
    block_status = evaluate_block_status(member)
    if block_status.is_blocked and not block_status.is_overridden:
        return ServiceResult.failure(f"Issue rejected: {block_status.primary_reason}")

    if book.is_retired:
        return ServiceResult.failure("This book has been retired and cannot be issued.")

    # FR-ISS-03 / FR-CAT-06: library-use-only titles are never issued out.
    if book.library_use_only:
        return ServiceResult.failure(
            'Issue rejected: This title is marked "Library use only" and cannot be issued out.'
        )

    copy_or_failure = _resolve_copy_for_issue(book=book, member=member, copy_barcode=copy_barcode)
    if isinstance(copy_or_failure, ServiceResult):
        return copy_or_failure
    copy = copy_or_failure

    # FR-ISS-03: loan limit.
    active_loan_count = Loan.objects.filter(member=member, status=LoanStatus.ACTIVE).count()
    if active_loan_count >= settings.max_concurrent_loans:
        return ServiceResult.failure(
            f"Issue rejected: Student already has {active_loan_count} active loan(s), reaching "
            f"maximum allowed ({settings.max_concurrent_loans})."
        )

    issue_date = timezone.localdate()
    loan = Loan.objects.create(
        member=member,
        book=book,
        copy=copy,
        due_date=calculate_due_date(issue_date, settings),
    )

    copy.status = CopyStatus.ISSUED
    copy.status_changed_date = timezone.now()
    copy.save(update_fields=["status", "status_changed_date"])

    fulfilled_request = BookRequest.objects.filter(
        book=book, status=BookRequestStatus.APPROVED, member=member
    ).first()
    if fulfilled_request:
        fulfilled_request.status = BookRequestStatus.ISSUED
        fulfilled_request.loan = loan
        if fulfilled_request.held_copy and fulfilled_request.held_copy != copy:
            # If a different copy was issued, release the held copy back to Available
            fulfilled_request.held_copy.status = CopyStatus.AVAILABLE
            fulfilled_request.held_copy.save(update_fields=["status"])
        fulfilled_request.save(update_fields=["status", "loan"])

    fulfilled_res = Reservation.objects.filter(
        book=book, status=ReservationStatus.READY, member=member
    ).first()
    if fulfilled_res:
        fulfilled_res.status = ReservationStatus.FULFILLED
        fulfilled_res.save(update_fields=["status"])

    notify_member(
        member=member,
        notification_type=NotificationType.LOAN_ISSUED,
        message=f'"{book.title}" has been issued to you. Due back by {loan.due_date}.',
        related_object=loan,
    )

    return ServiceResult.success(loan)


@transaction.atomic
def return_book(*, loan: Loan) -> ServiceResult:
    from .reservations import promote_next_reservation

    if loan.status == LoanStatus.RETURNED:
        return ServiceResult.failure("This loan has already been returned.")

    settings = LibrarySettings.load()
    return_date = timezone.localdate()
    overdue_days, amount = calculate_fine(loan.due_date, settings, return_date)

    existing_fine = getattr(loan, "fine", None)
    fine = existing_fine
    if amount > 0:
        if existing_fine:
            existing_fine.overdue_days = overdue_days
            existing_fine.amount = amount
            existing_fine.save(update_fields=["overdue_days", "amount"])
        else:
            from ..models import Fine

            fine = Fine.objects.create(loan=loan, overdue_days=overdue_days, amount=amount)
            notify_member(
                member=loan.member,
                notification_type=NotificationType.FINE_CREATED,
                message=f'A fine of Rs. {amount} was applied for the late return of "{loan.book.title}".',
                related_object=fine,
            )

    loan.status = LoanStatus.RETURNED
    loan.return_date = return_date
    loan.save(update_fields=["status", "return_date"])

    # FR-RET-03 / FR-RES-03: promote the next reservation in the FIFO queue,
    # or release the copy back into general circulation.
    copy = BookCopy.objects.select_for_update().get(pk=loan.copy_id)
    promoted = promote_next_reservation(book=loan.book)
    copy.status = CopyStatus.HELD if promoted else CopyStatus.AVAILABLE
    copy.status_changed_date = timezone.now()
    copy.save(update_fields=["status", "status_changed_date"])

    notify_member(
        member=loan.member,
        notification_type=NotificationType.LOAN_RETURNED,
        message=f'You have returned "{loan.book.title}".',
        related_object=loan,
    )

    return ServiceResult.success({"loan": loan, "fineAmount": amount})


def renew_loan(*, loan: Loan) -> ServiceResult:
    if loan.status != LoanStatus.ACTIVE:
        return ServiceResult.failure("Only active loans can be renewed.")

    settings = LibrarySettings.load()
    if loan.renewal_count >= settings.max_renewals_per_loan:
        return ServiceResult.failure(
            f"Renewal rejected: maximum renewals ({settings.max_renewals_per_loan}) already reached."
        )

    from ..models import Reservation

    has_pending_reservation = Reservation.objects.filter(
        book=loan.book, status=ReservationStatus.WAITING
    ).exists()
    if has_pending_reservation:
        return ServiceResult.failure(
            "Renewal rejected: another member has a pending reservation for this title."
        )

    loan.due_date = calculate_renewed_due_date(loan, settings)
    loan.renewal_count += 1
    loan.save(update_fields=["due_date", "renewal_count"])
    return ServiceResult.success(loan)


@transaction.atomic
def update_loan(
    *,
    loan: Loan,
    due_date=None,
    copy_barcode: str | None = None,
    accession_number: str | None = None,
) -> ServiceResult:
    if loan.status != LoanStatus.ACTIVE:
        return ServiceResult.failure("Only active loans can be edited.")

    fields_to_update = []

    if due_date is not None:
        if due_date < loan.issue_date:
            return ServiceResult.failure("Due date cannot be earlier than the issue date.")
        loan.due_date = due_date
        fields_to_update.append("due_date")

    target_book = loan.book
    if accession_number is not None and accession_number.strip():
        acc = accession_number.strip()
        if acc != loan.book.accession_number:
            new_book = Book.objects.filter(accession_number=acc).first()
            if not new_book:
                return ServiceResult.failure("No book found for that accession number.")
            if new_book.is_retired:
                return ServiceResult.failure("This book has been retired and cannot be assigned.")
            if new_book.library_use_only:
                return ServiceResult.failure('This title is marked "Library use only" and cannot be issued out.')
            target_book = new_book

    target_copy = None
    barcode = copy_barcode.strip() if copy_barcode else None

    if barcode:
        current_barcode = loan.copy.barcode if loan.copy else None
        if barcode != current_barcode or target_book.id != loan.book_id:
            new_copy = BookCopy.objects.select_for_update().filter(barcode=barcode).first()
            if not new_copy:
                return ServiceResult.failure("No copy found for that barcode.")
            if new_copy.book_id != target_book.id:
                if accession_number is None or not accession_number.strip():
                    if new_copy.book.is_retired:
                        return ServiceResult.failure("This book has been retired and cannot be assigned.")
                    if new_copy.book.library_use_only:
                        return ServiceResult.failure('This title is marked "Library use only" and cannot be issued out.')
                    target_book = new_copy.book
                else:
                    return ServiceResult.failure("That barcode does not match the selected replacement book.")

            if new_copy.status == CopyStatus.ISSUED and new_copy.id != loan.copy_id:
                return ServiceResult.failure("This copy is already issued to another member.")
            if new_copy.status in (CopyStatus.LOST, CopyStatus.DAMAGED, CopyStatus.WITHDRAWN):
                return ServiceResult.failure(f"This copy is marked {new_copy.status} and cannot be assigned.")
            target_copy = new_copy
    elif target_book.id != loan.book_id:
        available_copy = (
            BookCopy.objects.select_for_update()
            .filter(book=target_book, status=CopyStatus.AVAILABLE)
            .order_by("copy_number")
            .first()
        )
        if not available_copy:
            return ServiceResult.failure("No copies of the replacement book are currently available.")
        target_copy = available_copy

    if target_copy and target_copy.id != loan.copy_id:
        old_copy = loan.copy
        if old_copy:
            old_copy.status = CopyStatus.AVAILABLE
            old_copy.status_changed_date = timezone.now()
            old_copy.save(update_fields=["status", "status_changed_date"])

        target_copy.status = CopyStatus.ISSUED
        target_copy.status_changed_date = timezone.now()
        target_copy.save(update_fields=["status", "status_changed_date"])

        loan.copy = target_copy
        fields_to_update.append("copy")

    if target_book.id != loan.book_id:
        loan.book = target_book
        fields_to_update.append("book")

    if fields_to_update:
        loan.save(update_fields=fields_to_update)

    return ServiceResult.success(loan)

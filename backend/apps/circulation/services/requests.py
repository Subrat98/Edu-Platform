"""
BookRequest workflow, ported from src/store/requestsStore.ts:
request() / cancel() / approve() / reject() / markIssued() / checkExpiries().
markIssued() is folded into circulation.services.loans.issue_book (it fires
when an approved request's held copy is actually scanned out).
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.catalogue.models import BookCopy, CopyStatus
from apps.core.results import ServiceResult
from apps.librarysettings.models import LibrarySettings
from apps.members.models import MemberStatus
from apps.notifications.models import NotificationType
from apps.notifications.services import notify_member

from ..models import BookRequest, BookRequestStatus, Loan, LoanStatus


def create_book_request(*, member, book) -> ServiceResult:
    if member.status != MemberStatus.ACTIVE:
        return ServiceResult.failure("Only active members can request a book.")
    if book.is_retired:
        return ServiceResult.failure("This book has been retired and cannot be requested.")
    if book.library_use_only:
        return ServiceResult.failure(
            'This title is marked "Library use only" and cannot be requested for loan.'
        )
    has_open_request = BookRequest.objects.filter(
        member=member, book=book, status__in=[BookRequestStatus.PENDING, BookRequestStatus.APPROVED]
    ).exists()
    if has_open_request:
        return ServiceResult.failure("You already have an open request for this title.")

    settings = LibrarySettings.load()
    active_loan_count = Loan.objects.filter(member=member, status=LoanStatus.ACTIVE).count()
    if active_loan_count >= settings.max_concurrent_loans:
        return ServiceResult.failure("You have reached your maximum number of active loans.")

    request = BookRequest.objects.create(member=member, book=book)
    return ServiceResult.success(request)


def cancel_book_request(*, book_request: BookRequest) -> ServiceResult:
    if book_request.status not in (BookRequestStatus.PENDING, BookRequestStatus.APPROVED):
        return ServiceResult.failure("This request can no longer be cancelled.")
    if book_request.status == BookRequestStatus.APPROVED and book_request.held_copy:
        book_request.held_copy.status = CopyStatus.AVAILABLE
        book_request.held_copy.save(update_fields=["status"])
    book_request.status = BookRequestStatus.CANCELLED
    book_request.save(update_fields=["status"])
    return ServiceResult.success(book_request)


@transaction.atomic
def approve_request(*, book_request: BookRequest) -> ServiceResult:
    if book_request.status != BookRequestStatus.PENDING:
        return ServiceResult.failure("Only pending requests can be approved.")

    settings = LibrarySettings.load()
    copy = (
        BookCopy.objects.select_for_update()
        .filter(book=book_request.book, status=CopyStatus.AVAILABLE)
        .order_by("copy_number")
        .first()
    )
    if not copy:
        return ServiceResult.failure("No copies are currently available to hold for this request.")

    copy.status = CopyStatus.HELD
    copy.status_changed_date = timezone.now()
    copy.save(update_fields=["status", "status_changed_date"])

    today = timezone.localdate()
    book_request.status = BookRequestStatus.APPROVED
    book_request.held_copy = copy
    book_request.ready_date = today
    book_request.expiry_date = today + timedelta(days=settings.reservation_hold_days)
    book_request.save(update_fields=["status", "held_copy", "ready_date", "expiry_date"])

    notify_member(
        member=book_request.member,
        notification_type=NotificationType.REQUEST_APPROVED,
        message=(
            f'Your request for "{book_request.book.title}" was approved. Please collect it within '
            f"{settings.reservation_hold_days} day(s)."
        ),
        related_object=book_request,
    )
    return ServiceResult.success(book_request)


def reject_request(*, book_request: BookRequest, reason: str | None = None) -> ServiceResult:
    if book_request.status != BookRequestStatus.PENDING:
        return ServiceResult.failure("Only pending requests can be rejected.")
    book_request.status = BookRequestStatus.REJECTED
    book_request.reject_reason = reason
    book_request.save(update_fields=["status", "reject_reason"])

    message = f'Your request for "{book_request.book.title}" was rejected.'
    if reason:
        message += f" Reason: {reason}"
    notify_member(
        member=book_request.member,
        notification_type=NotificationType.REQUEST_REJECTED,
        message=message,
        related_object=book_request,
    )
    return ServiceResult.success(book_request)


def expire_requests_sweep() -> int:
    """Expires unclaimed Approved requests whose hold window has passed,
    releasing the held copy. Called by the Celery sweep task (Phase 5)."""
    today = timezone.localdate()
    expired = list(BookRequest.objects.filter(status=BookRequestStatus.APPROVED, expiry_date__lt=today))
    for request in expired:
        with transaction.atomic():
            request.status = BookRequestStatus.EXPIRED
            request.save(update_fields=["status"])
            if request.held_copy:
                request.held_copy.status = CopyStatus.AVAILABLE
                request.held_copy.save(update_fields=["status"])
    return len(expired)

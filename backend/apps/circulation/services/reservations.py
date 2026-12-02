"""
Reservation FIFO queue, ported from src/store/reservationsStore.ts:
reserve() / cancel() / promoteNext() / checkExpiries().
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

from ..models import Reservation, ReservationStatus


def reserve_book(*, member, book) -> ServiceResult:
    if member.status != MemberStatus.ACTIVE:
        return ServiceResult.failure("Only active members can place a reservation.")
    if book.available_copies > 0:
        return ServiceResult.failure(
            "This book currently has available copies; issue it directly instead of reserving."
        )
    already_reserved = Reservation.objects.filter(
        member=member, book=book, status__in=[ReservationStatus.WAITING, ReservationStatus.READY]
    ).exists()
    if already_reserved:
        return ServiceResult.failure("You already have an active reservation for this title.")

    last_position = (
        Reservation.objects.filter(book=book, status=ReservationStatus.WAITING)
        .order_by("-queue_position")
        .values_list("queue_position", flat=True)
        .first()
    ) or 0
    reservation = Reservation.objects.create(
        member=member, book=book, queue_position=last_position + 1, status=ReservationStatus.WAITING
    )
    return ServiceResult.success(reservation)


@transaction.atomic
def cancel_reservation(*, reservation: Reservation) -> ServiceResult:
    if reservation.status not in (ReservationStatus.WAITING, ReservationStatus.READY):
        return ServiceResult.failure("This reservation can no longer be cancelled.")

    was_ready = reservation.status == ReservationStatus.READY
    reservation.status = ReservationStatus.CANCELLED
    reservation.save(update_fields=["status"])

    if was_ready:
        _release_or_promote_held_copy(reservation.book)
    else:
        _resequence_queue(reservation.book)
    return ServiceResult.success(reservation)


def _resequence_queue(book) -> None:
    waiting = list(
        Reservation.objects.filter(book=book, status=ReservationStatus.WAITING).order_by("queue_position")
    )
    for index, reservation in enumerate(waiting, start=1):
        if reservation.queue_position != index:
            reservation.queue_position = index
            reservation.save(update_fields=["queue_position"])


def _release_or_promote_held_copy(book) -> None:
    held_copy = BookCopy.objects.select_for_update().filter(book=book, status=CopyStatus.HELD).first()
    promoted = promote_next_reservation(book=book)
    if held_copy and not promoted:
        held_copy.status = CopyStatus.AVAILABLE
        held_copy.save(update_fields=["status"])


def promote_next_reservation(*, book) -> Reservation | None:
    settings = LibrarySettings.load()
    next_reservation = (
        Reservation.objects.filter(book=book, status=ReservationStatus.WAITING)
        .order_by("queue_position")
        .first()
    )
    if not next_reservation:
        return None
    today = timezone.localdate()
    next_reservation.status = ReservationStatus.READY
    next_reservation.ready_date = today
    next_reservation.expiry_date = today + timedelta(days=settings.reservation_hold_days)
    next_reservation.save(update_fields=["status", "ready_date", "expiry_date"])

    notify_member(
        member=next_reservation.member,
        notification_type=NotificationType.RESERVATION_READY,
        message=(
            f'"{book.title}" is ready for you to collect. Please visit the library within '
            f"{settings.reservation_hold_days} day(s)."
        ),
        related_object=next_reservation,
    )
    return next_reservation


def expire_reservations_sweep() -> int:
    """Expires Ready reservations whose hold window has passed, releasing or
    promoting the held copy. Called by the Celery sweep task (Phase 5) in
    place of the frontend's client-triggered checkExpiries()."""
    today = timezone.localdate()
    expired = list(Reservation.objects.filter(status=ReservationStatus.READY, expiry_date__lt=today))
    for reservation in expired:
        with transaction.atomic():
            reservation.status = ReservationStatus.EXPIRED
            reservation.save(update_fields=["status"])
            _release_or_promote_held_copy(reservation.book)
    return len(expired)

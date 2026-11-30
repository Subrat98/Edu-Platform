from datetime import timedelta

import pytest
from django.utils import timezone

from apps.catalogue.models import CopyStatus

from ..models import BookRequest, BookRequestStatus, ReservationStatus
from ..services import (
    approve_request,
    cancel_book_request,
    cancel_reservation,
    create_book_request,
    expire_reservations_sweep,
    expire_requests_sweep,
    issue_book,
    reject_request,
    reserve_book,
    return_book,
)

pytestmark = pytest.mark.django_db


class TestReserveBook:
    def test_cannot_reserve_book_with_available_copies(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=2)
        result = reserve_book(member=member, book=book)
        assert result.ok is False
        assert "available copies" in result.error.lower()

    def test_can_reserve_fully_issued_book(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        issue_book(member=borrower, book=book)

        reserver = make_member()
        result = reserve_book(member=reserver, book=book)
        assert result.ok is True
        assert result.data.queue_position == 1
        assert result.data.status == ReservationStatus.WAITING

    def test_queue_positions_increment(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        issue_book(member=borrower, book=book)

        first = reserve_book(member=make_member(), book=book).data
        second = reserve_book(member=make_member(), book=book).data
        assert first.queue_position == 1
        assert second.queue_position == 2

    def test_cannot_double_reserve_same_book(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        issue_book(member=borrower, book=book)

        reserver = make_member()
        reserve_book(member=reserver, book=book)
        result = reserve_book(member=reserver, book=book)
        assert result.ok is False


class TestCancelReservation:
    def test_cancel_waiting_resequences_queue(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        issue_book(member=borrower, book=book)

        first = reserve_book(member=make_member(), book=book).data
        second = reserve_book(member=make_member(), book=book).data
        third = reserve_book(member=make_member(), book=book).data

        cancel_reservation(reservation=first)
        second.refresh_from_db()
        third.refresh_from_db()
        assert second.queue_position == 1
        assert third.queue_position == 2

    def test_cancel_ready_reservation_promotes_next_and_releases_held_copy_if_none(
        self, settings_obj, make_member, make_book
    ):
        borrower = make_member()
        book = make_book(total_copies=1)
        loan = issue_book(member=borrower, book=book).data
        reservation = reserve_book(member=make_member(), book=book).data
        return_book(loan=loan)  # promotes the reservation to Ready, holds the copy

        reservation.refresh_from_db()
        assert reservation.status == ReservationStatus.READY

        cancel_reservation(reservation=reservation)
        book.copies.first().refresh_from_db()
        assert book.copies.first().status == CopyStatus.AVAILABLE


class TestExpireReservationsSweep:
    def test_expires_past_due_ready_reservations(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        loan = issue_book(member=borrower, book=book).data
        reservation = reserve_book(member=make_member(), book=book).data
        return_book(loan=loan)

        reservation.refresh_from_db()
        reservation.expiry_date = timezone.localdate() - timedelta(days=1)
        reservation.save(update_fields=["expiry_date"])

        expired_count = expire_reservations_sweep()
        assert expired_count == 1
        reservation.refresh_from_db()
        assert reservation.status == ReservationStatus.EXPIRED
        book.copies.first().refresh_from_db()
        assert book.copies.first().status == CopyStatus.AVAILABLE


class TestBookRequestWorkflow:
    def test_rejects_library_use_only_book(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(library_use_only=True)
        result = create_book_request(member=member, book=book)
        assert result.ok is False

    def test_rejects_duplicate_open_request(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        create_book_request(member=member, book=book)
        result = create_book_request(member=member, book=book)
        assert result.ok is False

    def test_approve_holds_a_copy(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=1)
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)

        result = approve_request(book_request=request)
        assert result.ok is True
        assert result.data.status == BookRequestStatus.APPROVED
        assert result.data.held_copy is not None
        result.data.held_copy.refresh_from_db()
        assert result.data.held_copy.status == CopyStatus.HELD

    def test_approve_fails_when_no_copies_available(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        issue_book(member=borrower, book=book)

        requester = make_member()
        create_book_request(member=requester, book=book)
        request = BookRequest.objects.get(member=requester, book=book)
        result = approve_request(book_request=request)
        assert result.ok is False

    def test_reject_sets_reason(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)
        result = reject_request(book_request=request, reason="Title already overdue elsewhere.")
        assert result.ok is True
        assert result.data.status == BookRequestStatus.REJECTED
        assert result.data.reject_reason == "Title already overdue elsewhere."

    def test_cancel_approved_request_releases_held_copy(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=1)
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=request)

        result = cancel_book_request(book_request=request)
        assert result.ok is True
        book.copies.first().refresh_from_db()
        assert book.copies.first().status == CopyStatus.AVAILABLE

    def test_expire_requests_sweep_releases_unclaimed_held_copy(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=1)
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=request)
        request.refresh_from_db()
        request.expiry_date = timezone.localdate() - timedelta(days=1)
        request.save(update_fields=["expiry_date"])

        expired_count = expire_requests_sweep()
        assert expired_count == 1
        request.refresh_from_db()
        assert request.status == BookRequestStatus.EXPIRED
        book.copies.first().refresh_from_db()
        assert book.copies.first().status == CopyStatus.AVAILABLE

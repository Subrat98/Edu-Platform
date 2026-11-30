from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.catalogue.models import CopyStatus
from apps.core.choices import Role

from ..models import BookRequestStatus, Fine, FineStatus, Loan, LoanStatus, ReservationStatus
from ..services import issue_book, renew_loan, return_book, update_loan
from ..services.requests import approve_request, create_book_request
from ..services.reservations import reserve_book

pytestmark = pytest.mark.django_db


class TestIssueBookRules:
    def test_rejects_inactive_member(self, settings_obj, make_member, make_book):
        member = make_member(status="Suspended")
        book = make_book()
        result = issue_book(member=member, book=book)
        assert result.ok is False
        assert "membership inactive" in result.error.lower()

    def test_rejects_blocked_member_without_override(self, settings_obj, make_member, make_book):
        member = make_member()
        blocking_book = make_book()
        Loan.objects.create(
            member=member,
            book=blocking_book,
            copy=blocking_book.copies.first(),
            due_date=timezone.localdate() - timedelta(days=20),
            status=LoanStatus.ACTIVE,
        )
        target_book = make_book()
        result = issue_book(member=member, book=target_book)
        assert result.ok is False
        assert "Issue rejected:" in result.error

    def test_allows_blocked_member_with_override(self, settings_obj, make_member, make_book):
        from apps.members.services import override_block

        member = make_member()
        other_book = make_book()
        Loan.objects.create(
            member=member,
            book=other_book,
            copy=other_book.copies.first(),
            due_date=timezone.localdate() - timedelta(days=20),
            status=LoanStatus.ACTIVE,
        )
        admin = User.objects.create_user(username="admin1", password="pass1234", name="Admin", role=Role.ADMIN)
        override_block(member=member, actor=admin, reason="Verified manually.")

        target_book = make_book()
        result = issue_book(member=member, book=target_book)
        assert result.ok is True

    def test_rejects_retired_book(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        book.is_retired = True
        book.save(update_fields=["is_retired"])
        result = issue_book(member=member, book=book)
        assert result.ok is False
        assert "retired" in result.error.lower()

    def test_rejects_library_use_only_book(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(library_use_only=True)
        result = issue_book(member=member, book=book)
        assert result.ok is False
        assert "library use only" in result.error.lower()

    def test_rejects_mismatched_barcode(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        other_book = make_book()
        result = issue_book(member=member, book=book, copy_barcode=other_book.copies.first().barcode)
        assert result.ok is False
        assert "does not match" in result.error

    def test_rejects_already_issued_copy(self, settings_obj, make_member, make_book):
        member1 = make_member()
        member2 = make_member()
        book = make_book()
        copy = book.copies.first()
        issue_book(member=member1, book=book, copy_barcode=copy.barcode)
        result = issue_book(member=member2, book=book, copy_barcode=copy.barcode)
        assert result.ok is False
        assert "already issued" in result.error.lower()

    def test_rejects_held_copy_for_different_member(self, settings_obj, make_member, make_book):
        requester = make_member()
        other_member = make_member()
        book = make_book(total_copies=1)
        create_book_request(member=requester, book=book)
        from ..models import BookRequest

        req = BookRequest.objects.get(member=requester, book=book)
        approve_request(book_request=req)
        copy = book.copies.first()
        assert copy.status == CopyStatus.HELD

        result = issue_book(member=other_member, book=book, copy_barcode=copy.barcode)
        assert result.ok is False
        assert "held for another member" in result.error.lower()

    def test_no_available_copies(self, settings_obj, make_member, make_book):
        member1 = make_member()
        member2 = make_member()
        book = make_book(total_copies=1)
        issue_book(member=member1, book=book)
        result = issue_book(member=member2, book=book)
        assert result.ok is False
        assert "no copies" in result.error.lower()

    def test_rejects_when_loan_limit_reached(self, settings_obj, make_member, make_book):
        member = make_member()
        book1 = make_book()
        book2 = make_book()
        book3 = make_book()
        issue_book(member=member, book=book1)
        issue_book(member=member, book=book2)  # settings_obj.max_concurrent_loans == 2
        result = issue_book(member=member, book=book3)
        assert result.ok is False
        assert "maximum allowed" in result.error

    def test_successful_issue_creates_loan_and_updates_copy(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        result = issue_book(member=member, book=book)
        assert result.ok is True
        loan = result.data
        assert loan.status == LoanStatus.ACTIVE
        assert loan.due_date == timezone.localdate() + timedelta(days=14)
        loan.copy.refresh_from_db()
        assert loan.copy.status == CopyStatus.ISSUED

    def test_issuing_fulfills_approved_request(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=1)
        create_book_request(member=member, book=book)
        from ..models import BookRequest

        req = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=req)
        copy = book.copies.first()

        result = issue_book(member=member, book=book, copy_barcode=copy.barcode)
        assert result.ok is True
        req.refresh_from_db()
        assert req.status == BookRequestStatus.ISSUED
        assert req.loan_id == result.data.id

    def test_issuing_without_barcode_picks_held_copy(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=2)
        create_book_request(member=member, book=book)
        from ..models import BookRequest

        req = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=req)
        held_copy = req.held_copy

        # Call issue_book without copy_barcode
        result = issue_book(member=member, book=book)
        assert result.ok is True
        assert result.data.copy == held_copy
        req.refresh_from_db()
        assert req.status == BookRequestStatus.ISSUED

    def test_issuing_different_copy_releases_held_copy(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=2)
        create_book_request(member=member, book=book)
        from ..models import BookRequest

        req = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=req)
        held_copy = req.held_copy
        other_copy = book.copies.exclude(id=held_copy.id).first()

        result = issue_book(member=member, book=book, copy_barcode=other_copy.barcode)
        assert result.ok is True
        assert result.data.copy == other_copy
        req.refresh_from_db()
        assert req.status == BookRequestStatus.ISSUED
        held_copy.refresh_from_db()
        assert held_copy.status == CopyStatus.AVAILABLE


class TestReturnBook:
    def test_rejects_already_returned_loan(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        return_book(loan=loan)
        result = return_book(loan=loan)
        assert result.ok is False

    def test_on_time_return_has_no_fine(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        result = return_book(loan=loan)
        assert result.ok is True
        assert result.data["fineAmount"] == 0
        assert not Fine.objects.filter(loan=loan).exists()

    def test_overdue_return_creates_fine(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=5)
        loan.save(update_fields=["due_date"])

        result = return_book(loan=loan)
        assert result.ok is True
        assert result.data["fineAmount"] == 10  # 5 days * fine_per_day(2)
        fine = Fine.objects.get(loan=loan)
        assert fine.status == FineStatus.PENDING
        assert fine.overdue_days == 5

    def test_fine_capped_at_max_fine_per_book(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=90)
        loan.save(update_fields=["due_date"])

        result = return_book(loan=loan)
        assert result.data["fineAmount"] == 100  # capped at max_fine_per_book

    def test_return_releases_copy_when_no_reservation(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        return_book(loan=loan)
        loan.copy.refresh_from_db()
        assert loan.copy.status == CopyStatus.AVAILABLE

    def test_return_promotes_next_reservation_and_holds_copy(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        loan = issue_book(member=borrower, book=book).data

        waiting_member = make_member()
        reserve_result = reserve_book(member=waiting_member, book=book)
        assert reserve_result.ok is True

        return_book(loan=loan)
        loan.copy.refresh_from_db()
        assert loan.copy.status == CopyStatus.HELD

        reservation = reserve_result.data
        reservation.refresh_from_db()
        assert reservation.status == ReservationStatus.READY


class TestRenewLoan:
    def test_rejects_renewal_beyond_limit(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        first = renew_loan(loan=loan)
        assert first.ok is True  # max_renewals_per_loan == 1
        second = renew_loan(loan=loan)
        assert second.ok is False
        assert "maximum renewals" in second.error.lower()

    def test_renewal_extends_due_date(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        original_due_date = loan.due_date
        result = renew_loan(loan=loan)
        assert result.ok is True
        assert result.data.due_date == original_due_date + timedelta(days=14)
        assert result.data.renewal_count == 1

    def test_rejects_renewal_when_reservation_pending(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book()
        loan = issue_book(member=borrower, book=book).data

        waiting_member = make_member()
        reserve_book(member=waiting_member, book=book)

        result = renew_loan(loan=loan)
        assert result.ok is False
        assert "pending reservation" in result.error.lower()

    def test_rejects_renewing_returned_loan(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        return_book(loan=loan)
        result = renew_loan(loan=loan)
        assert result.ok is False


class TestUpdateLoanRules:
    def test_updates_due_date(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        new_due_date = loan.due_date + timedelta(days=7)

        result = update_loan(loan=loan, due_date=new_due_date)
        assert result.ok is True
        loan.refresh_from_db()
        assert loan.due_date == new_due_date

    def test_rejects_due_date_earlier_than_issue_date(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        invalid_due_date = loan.issue_date - timedelta(days=1)

        result = update_loan(loan=loan, due_date=invalid_due_date)
        assert result.ok is False
        assert "earlier than the issue date" in result.error

    def test_updates_copy_barcode(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book(total_copies=2)
        old_copy = book.copies.first()
        new_copy = book.copies.last()

        loan = issue_book(member=member, book=book, copy_barcode=old_copy.barcode).data
        assert loan.copy == old_copy
        old_copy.refresh_from_db()
        assert old_copy.status == CopyStatus.ISSUED

        result = update_loan(loan=loan, copy_barcode=new_copy.barcode)
        assert result.ok is True
        loan.refresh_from_db()
        assert loan.copy == new_copy

        old_copy.refresh_from_db()
        new_copy.refresh_from_db()
        assert old_copy.status == CopyStatus.AVAILABLE
        assert new_copy.status == CopyStatus.ISSUED

    def test_reassigns_to_different_book_by_accession_number(self, settings_obj, make_member, make_book):
        member = make_member()
        book1 = make_book()
        book2 = make_book()
        loan = issue_book(member=member, book=book1).data
        old_copy = loan.copy

        result = update_loan(loan=loan, accession_number=book2.accession_number)
        assert result.ok is True
        loan.refresh_from_db()
        assert loan.book == book2
        assert loan.copy.book == book2

        old_copy.refresh_from_db()
        assert old_copy.status == CopyStatus.AVAILABLE
        assert loan.copy.status == CopyStatus.ISSUED

    def test_reassigns_to_different_book_by_barcode(self, settings_obj, make_member, make_book):
        member = make_member()
        book1 = make_book()
        book2 = make_book()
        loan = issue_book(member=member, book=book1).data
        old_copy = loan.copy
        new_copy = book2.copies.first()

        result = update_loan(loan=loan, copy_barcode=new_copy.barcode)
        assert result.ok is True
        loan.refresh_from_db()
        assert loan.book == book2
        assert loan.copy == new_copy

        old_copy.refresh_from_db()
        new_copy.refresh_from_db()
        assert old_copy.status == CopyStatus.AVAILABLE
        assert new_copy.status == CopyStatus.ISSUED

    def test_rejects_mismatched_barcode_for_replacement_book(self, settings_obj, make_member, make_book):
        member = make_member()
        book1 = make_book()
        book2 = make_book()
        book3 = make_book()
        loan = issue_book(member=member, book=book1).data

        result = update_loan(
            loan=loan,
            accession_number=book2.accession_number,
            copy_barcode=book3.copies.first().barcode,
        )
        assert result.ok is False
        assert "does not match the selected replacement book" in result.error

    def test_rejects_already_issued_copy(self, settings_obj, make_member, make_book):
        member1 = make_member()
        member2 = make_member()
        book = make_book(total_copies=2)
        copy1 = book.copies.first()
        copy2 = book.copies.last()

        loan1 = issue_book(member=member1, book=book, copy_barcode=copy1.barcode).data
        loan2 = issue_book(member=member2, book=book, copy_barcode=copy2.barcode).data

        result = update_loan(loan=loan1, copy_barcode=copy2.barcode)
        assert result.ok is False
        assert "already issued" in result.error.lower()

    def test_rejects_editing_returned_loan(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        return_book(loan=loan)

        result = update_loan(loan=loan, due_date=loan.due_date + timedelta(days=5))
        assert result.ok is False
        assert "active loans can be edited" in result.error.lower()

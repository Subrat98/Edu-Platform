from datetime import timedelta

import pytest
from django.utils import timezone

from ..models import FineStatus
from ..services import collect_fine, issue_book, return_book, waive_fine

pytestmark = pytest.mark.django_db


def make_overdue_fine(settings_obj, make_member, make_book, overdue_days=5):
    member = make_member()
    book = make_book()
    loan = issue_book(member=member, book=book).data
    loan.due_date = timezone.localdate() - timedelta(days=overdue_days)
    loan.save(update_fields=["due_date"])
    result = return_book(loan=loan)
    return loan.fine


class TestCollectFine:
    def test_collect_pending_fine(self, settings_obj, make_member, make_book):
        fine = make_overdue_fine(settings_obj, make_member, make_book)
        result = collect_fine(fine=fine)
        assert result.ok is True
        assert result.data.status == FineStatus.COLLECTED
        assert result.data.collected_date is not None

    def test_cannot_collect_twice(self, settings_obj, make_member, make_book):
        fine = make_overdue_fine(settings_obj, make_member, make_book)
        collect_fine(fine=fine)
        result = collect_fine(fine=fine)
        assert result.ok is False


class TestWaiveFine:
    def test_waive_requires_reason(self, settings_obj, make_member, make_book):
        fine = make_overdue_fine(settings_obj, make_member, make_book)
        result = waive_fine(fine=fine, reason="")
        assert result.ok is False

    def test_waive_pending_fine(self, settings_obj, make_member, make_book):
        fine = make_overdue_fine(settings_obj, make_member, make_book)
        result = waive_fine(fine=fine, reason="Member provided a valid excuse.")
        assert result.ok is True
        assert result.data.status == FineStatus.WAIVED
        assert result.data.reason == "Member provided a valid excuse."

    def test_cannot_waive_collected_fine(self, settings_obj, make_member, make_book):
        fine = make_overdue_fine(settings_obj, make_member, make_book)
        collect_fine(fine=fine)
        result = waive_fine(fine=fine, reason="Too late now.")
        assert result.ok is False

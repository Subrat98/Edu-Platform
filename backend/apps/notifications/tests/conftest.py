import pytest

from apps.catalogue.services import create_book
from apps.librarysettings.models import LibrarySettings
from apps.members.services import create_member


@pytest.fixture
def settings_obj(db):
    settings = LibrarySettings.load()
    settings.loan_period_days = 14
    settings.max_concurrent_loans = 2
    settings.max_renewals_per_loan = 1
    settings.fine_per_day = 2
    settings.max_fine_per_book = 100
    settings.block_fine_threshold = 50
    settings.block_overdue_days = 10
    settings.reservation_hold_days = 3
    settings.due_reminder_lead_days = 2
    settings.save()
    return settings


@pytest.fixture
def make_member(db):
    counter = {"n": 0}

    def _make(**overrides):
        counter["n"] += 1
        fields = {
            "name": f"Member {counter['n']}",
            "roll_number": f"NROLL-{counter['n']:04d}",
            "department": "Science",
            "email": f"nmember{counter['n']}@example.com",
            "phone": "9876500000",
        }
        fields.update(overrides)
        result = create_member(**fields)
        assert result.ok, result.error
        return result.data["member"]

    return _make


@pytest.fixture
def make_book(db):
    counter = {"n": 0}

    def _make(total_copies=1, **overrides):
        counter["n"] += 1
        fields = {
            "accession_number": f"NACC-{counter['n']:04d}",
            "title": f"Notif Book {counter['n']}",
            "author": "Some Author",
            "category": "Science",
            "classification": "Course",
            "shelf_location": "A1",
        }
        fields.update(overrides)
        result = create_book(total_copies=total_copies, **fields)
        assert result.ok, result.error
        return result.data

    return _make

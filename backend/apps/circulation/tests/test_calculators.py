from datetime import date
from decimal import Decimal
from types import SimpleNamespace

from ..services.calculators import calculate_due_date, calculate_fine, calculate_renewed_due_date, can_issue_more_books


def fake_settings(**overrides):
    defaults = {
        "loan_period_days": 14,
        "fine_per_day": Decimal("2"),
        "max_fine_per_book": Decimal("100"),
        "max_concurrent_loans": 3,
    }
    defaults.update(overrides)
    return SimpleNamespace(**defaults)


def test_calculate_due_date():
    assert calculate_due_date(date(2026, 1, 1), fake_settings()) == date(2026, 1, 15)


def test_calculate_renewed_due_date_extends_from_current_due_date():
    loan = SimpleNamespace(due_date=date(2026, 1, 15))
    assert calculate_renewed_due_date(loan, fake_settings()) == date(2026, 1, 29)


def test_calculate_fine_no_overdue():
    days, amount = calculate_fine(date(2026, 1, 15), fake_settings(), date(2026, 1, 15))
    assert days == 0
    assert amount == Decimal("0")


def test_calculate_fine_overdue():
    days, amount = calculate_fine(date(2026, 1, 1), fake_settings(), date(2026, 1, 6))
    assert days == 5
    assert amount == Decimal("10")


def test_calculate_fine_capped_at_max():
    days, amount = calculate_fine(date(2026, 1, 1), fake_settings(), date(2026, 3, 1))
    assert amount == Decimal("100")


def test_can_issue_more_books():
    assert can_issue_more_books(2, fake_settings(max_concurrent_loans=3)) is True
    assert can_issue_more_books(3, fake_settings(max_concurrent_loans=3)) is False

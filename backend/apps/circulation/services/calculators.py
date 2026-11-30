"""
Pure date/fine arithmetic, ported from src/utils/loanCalculator.ts and
src/utils/fineCalculator.ts. Kept side-effect free and separate from the
mutating service functions so they're trivial to unit test in isolation.
"""
from datetime import date, timedelta
from decimal import Decimal


def calculate_due_date(issue_date: date, settings) -> date:
    return issue_date + timedelta(days=settings.loan_period_days)


def calculate_renewed_due_date(loan, settings) -> date:
    return loan.due_date + timedelta(days=settings.loan_period_days)


def calculate_fine(due_date: date, settings, return_date: date) -> tuple[int, Decimal]:
    """Returns (overdue_days, amount). amount is capped at max_fine_per_book."""
    overdue_days = max(0, (return_date - due_date).days)
    if overdue_days == 0:
        return 0, Decimal("0")
    amount = min(Decimal(overdue_days) * settings.fine_per_day, settings.max_fine_per_book)
    return overdue_days, amount


def can_issue_more_books(active_loan_count: int, settings) -> bool:
    return active_loan_count < settings.max_concurrent_loans

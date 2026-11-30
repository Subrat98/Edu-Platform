"""
The Celery Beat sweep that replaces the frontend's client-triggered
checkExpiries() (called on every app load in src/App.tsx) with a real
server-side authority. Scheduled in config/settings/base.py's
CELERY_BEAT_SCHEDULE.
"""
from datetime import timedelta

from celery import shared_task
from django.contrib.contenttypes.models import ContentType
from django.utils import timezone

from apps.circulation.models import Loan, LoanStatus
from apps.circulation.services import expire_reservations_sweep, expire_requests_sweep
from apps.librarysettings.models import LibrarySettings

from .emails import send_member_email
from .models import Notification, NotificationType
from .services import notify_member


def _already_notified_today(loan, notification_type) -> bool:
    today = timezone.localdate()
    content_type = ContentType.objects.get_for_model(loan)
    return Notification.objects.filter(
        notification_type=notification_type,
        related_content_type=content_type,
        related_object_id=loan.id,
        created_at__date=today,
    ).exists()


def notify_due_soon_loans() -> int:
    settings = LibrarySettings.load()
    due_date = timezone.localdate() + timedelta(days=settings.due_reminder_lead_days)
    loans = Loan.objects.filter(status=LoanStatus.ACTIVE, due_date=due_date).select_related("member", "book")
    count = 0
    for loan in loans:
        if _already_notified_today(loan, NotificationType.LOAN_DUE_SOON):
            continue
        notif = notify_member(
            member=loan.member,
            notification_type=NotificationType.LOAN_DUE_SOON,
            message=f'"{loan.book.title}" is due back on {loan.due_date}.',
            related_object=loan,
        )
        if notif:
            count += 1
            send_member_email(
                member=loan.member,
                subject=f'Due Soon: "{loan.book.title}"',
                body=(
                    f"Dear {loan.member.name},\n\n"
                    f'Your borrowed book "{loan.book.title}" is due back on {loan.due_date}.\n'
                    f"Please return or renew it to avoid overdue fines.\n\n"
                    f"Pathani Samanta College Library"
                ),
            )
    return count


def notify_overdue_loans() -> int:
    today = timezone.localdate()
    loans = Loan.objects.filter(status=LoanStatus.ACTIVE, due_date__lt=today).select_related("member", "book")
    count = 0
    for loan in loans:
        if _already_notified_today(loan, NotificationType.LOAN_OVERDUE):
            continue
        overdue_days = (today - loan.due_date).days
        notif = notify_member(
            member=loan.member,
            notification_type=NotificationType.LOAN_OVERDUE,
            message=f'"{loan.book.title}" is {overdue_days} day(s) overdue. Please return it as soon as possible.',
            related_object=loan,
        )
        if notif:
            count += 1
            if overdue_days == 1:
                send_member_email(
                    member=loan.member,
                    subject=f'Overdue Notice: "{loan.book.title}"',
                    body=(
                        f"Dear {loan.member.name},\n\n"
                        f'Your borrowed book "{loan.book.title}" is {overdue_days} day(s) overdue.\n'
                        f"Please return it as soon as possible to avoid accumulating fines.\n\n"
                        f"Pathani Samanta College Library"
                    ),
                )
    return count


@shared_task
def run_notification_sweep() -> dict:
    expired_requests = expire_requests_sweep()
    expired_reservations = expire_reservations_sweep()
    due_soon = notify_due_soon_loans()
    overdue = notify_overdue_loans()
    from .services import sweep_live_notices

    sweep_live_notices()
    return {
        "expiredRequests": expired_requests,
        "expiredReservations": expired_reservations,
        "dueSoonNotified": due_soon,
        "overdueNotified": overdue,
    }

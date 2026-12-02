from datetime import timedelta
from unittest.mock import patch

import pytest
from django.core import mail
from django.utils import timezone

from apps.circulation.services import issue_book

from ..emails import send_member_email
from ..models import Notification, NotificationType
from ..tasks import notify_due_soon_loans, notify_overdue_loans, run_notification_sweep

pytestmark = pytest.mark.django_db


class TestDueSoonSweep:
    def test_notifies_loans_due_within_lead_days(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=2)  # settings_obj.due_reminder_lead_days == 2
        loan.save(update_fields=["due_date"])

        count = notify_due_soon_loans()
        assert count == 1
        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.LOAN_DUE_SOON
        ).exists()

    def test_does_not_duplicate_same_day_notification(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=2)
        loan.save(update_fields=["due_date"])

        notify_due_soon_loans()
        second_run_count = notify_due_soon_loans()
        assert second_run_count == 0
        assert (
            Notification.objects.filter(
                recipient_user=member.user, notification_type=NotificationType.LOAN_DUE_SOON
            ).count()
            == 1
        )

    def test_does_not_notify_loans_outside_lead_window(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=10)
        loan.save(update_fields=["due_date"])

        assert notify_due_soon_loans() == 0


class TestOverdueSweep:
    def test_notifies_overdue_active_loans(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=3)
        loan.save(update_fields=["due_date"])

        count = notify_overdue_loans()
        assert count == 1
        notification = Notification.objects.get(
            recipient_user=member.user, notification_type=NotificationType.LOAN_OVERDUE
        )
        assert "3 day(s) overdue" in notification.message

    def test_does_not_duplicate_same_day(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=3)
        loan.save(update_fields=["due_date"])

        notify_overdue_loans()
        assert notify_overdue_loans() == 0


class TestRunNotificationSweep:
    def test_returns_summary_dict(self, settings_obj, make_member, make_book):
        result = run_notification_sweep()
        assert set(result.keys()) == {
            "expiredRequests",
            "expiredReservations",
            "dueSoonNotified",
            "overdueNotified",
        }

    def test_also_expires_stale_requests_and_reservations(self, settings_obj, make_member, make_book):
        from apps.circulation.models import BookRequest, BookRequestStatus
        from apps.circulation.services import approve_request, create_book_request

        member = make_member()
        book = make_book()
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=request)
        request.refresh_from_db()
        request.expiry_date = timezone.localdate() - timedelta(days=1)
        request.save(update_fields=["expiry_date"])

        result = run_notification_sweep()
        assert result["expiredRequests"] == 1
        request.refresh_from_db()
        assert request.status == BookRequestStatus.EXPIRED


class TestNotificationEmails:
    def test_due_soon_sends_email_once(self, settings_obj, make_member, make_book):
        member = make_member(email="member.due@example.com")
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=settings_obj.due_reminder_lead_days)
        loan.save(update_fields=["due_date"])

        mail.outbox.clear()
        count = notify_due_soon_loans()

        assert count == 1
        assert len(mail.outbox) == 1
        sent_email = mail.outbox[0]
        assert sent_email.to == ["member.due@example.com"]
        assert f'Due Soon: "{book.title}"' in sent_email.subject
        assert str(loan.due_date) in sent_email.body

    def test_due_soon_not_repeated_on_second_sweep(self, settings_obj, make_member, make_book):
        member = make_member(email="member.due2@example.com")
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=settings_obj.due_reminder_lead_days)
        loan.save(update_fields=["due_date"])

        mail.outbox.clear()
        assert notify_due_soon_loans() == 1
        assert len(mail.outbox) == 1

        # Second sweep
        mail.outbox.clear()
        assert notify_due_soon_loans() == 0
        assert len(mail.outbox) == 0

    def test_overdue_email_sent_once_on_day_1_only(self, settings_obj, make_member, make_book):
        member1 = make_member(email="day1@example.com")
        book1 = make_book()
        loan1 = issue_book(member=member1, book=book1).data
        loan1.due_date = timezone.localdate() - timedelta(days=1)  # 1 day overdue
        loan1.save(update_fields=["due_date"])

        member2 = make_member(email="day2@example.com")
        book2 = make_book()
        loan2 = issue_book(member=member2, book=book2).data
        loan2.due_date = timezone.localdate() - timedelta(days=2)  # 2 days overdue
        loan2.save(update_fields=["due_date"])

        mail.outbox.clear()
        count = notify_overdue_loans()

        # Both get in-app notifications
        assert count == 2
        # Only day 1 gets an email
        assert len(mail.outbox) == 1
        sent_email = mail.outbox[0]
        assert sent_email.to == ["day1@example.com"]
        assert f'Overdue Notice: "{book1.title}"' in sent_email.subject
        assert "1 day(s) overdue" in sent_email.body

    def test_overdue_email_not_repeated_on_second_sweep(self, settings_obj, make_member, make_book):
        member = make_member(email="overdue.repeat@example.com")
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=1)
        loan.save(update_fields=["due_date"])

        mail.outbox.clear()
        assert notify_overdue_loans() == 1
        assert len(mail.outbox) == 1

        # Second sweep
        mail.outbox.clear()
        assert notify_overdue_loans() == 0
        assert len(mail.outbox) == 0

    def test_skipped_when_member_has_no_email(self, settings_obj, make_member, make_book):
        member = make_member(email="")
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=settings_obj.due_reminder_lead_days)
        loan.save(update_fields=["due_date"])

        mail.outbox.clear()
        # Due soon sweep creates in-app notification for the member user, but skips email
        count = notify_due_soon_loans()
        assert count == 1
        assert len(mail.outbox) == 0

        # Direct function check
        result = send_member_email(member, "Test Subject", "Test Body")
        assert result is False

    def test_due_soon_sweep_survives_smtp_error(self, settings_obj, make_member, make_book):
        member = make_member(email="error@example.com")
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() + timedelta(days=settings_obj.due_reminder_lead_days)
        loan.save(update_fields=["due_date"])

        with patch("apps.notifications.emails.send_mail", side_effect=OSError("SMTP server unreachable")):
            count = notify_due_soon_loans()

        assert count == 1
        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.LOAN_DUE_SOON
        ).exists()

    def test_overdue_sweep_survives_smtp_error(self, settings_obj, make_member, make_book):
        member = make_member(email="error_overdue@example.com")
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=1)
        loan.save(update_fields=["due_date"])

        with patch("apps.notifications.emails.send_mail", side_effect=OSError("SMTP timeout")):
            count = notify_overdue_loans()

        assert count == 1
        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.LOAN_OVERDUE
        ).exists()


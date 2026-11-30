from datetime import timedelta

import pytest
from django.utils import timezone

from apps.circulation.models import BookRequest
from apps.circulation.services import approve_request, create_book_request, issue_book, reject_request, return_book
from apps.circulation.services.reservations import reserve_book

from ..models import Notification, NotificationType
from ..services import notify, notify_member

pytestmark = pytest.mark.django_db


class TestNotifyService:
    def test_notify_creates_notification_for_recipient(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        notification = notify(
            recipient_user=member.user,
            notification_type=NotificationType.LOAN_ISSUED,
            message="Test message",
            related_object=loan,
        )
        assert notification is not None
        assert notification.related_object == loan

    def test_notify_skips_when_recipient_is_none(self):
        result = notify(recipient_user=None, notification_type=NotificationType.LOAN_ISSUED, message="x")
        assert result is None

    def test_notify_member_skips_when_no_linked_user(self, settings_obj, make_member):
        member = make_member()
        member.user.delete()
        member.refresh_from_db()
        result = notify_member(member=member, notification_type=NotificationType.LOAN_ISSUED, message="x")
        assert result is None


class TestCirculationNotificationHooks:
    def test_issue_book_notifies_member(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        issue_book(member=member, book=book)
        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.LOAN_ISSUED
        ).exists()

    def test_return_overdue_book_notifies_fine_created(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        loan.due_date = timezone.localdate() - timedelta(days=5)
        loan.save(update_fields=["due_date"])
        return_book(loan=loan)

        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.LOAN_RETURNED
        ).exists()
        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.FINE_CREATED
        ).exists()

    def test_on_time_return_does_not_notify_fine_created(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        loan = issue_book(member=member, book=book).data
        return_book(loan=loan)
        assert not Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.FINE_CREATED
        ).exists()

    def test_reservation_promotion_notifies_ready(self, settings_obj, make_member, make_book):
        borrower = make_member()
        book = make_book(total_copies=1)
        loan = issue_book(member=borrower, book=book).data
        waiter = make_member()
        reserve_book(member=waiter, book=book)

        return_book(loan=loan)
        assert Notification.objects.filter(
            recipient_user=waiter.user, notification_type=NotificationType.RESERVATION_READY
        ).exists()

    def test_approve_request_notifies_member(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)
        approve_request(book_request=request)
        assert Notification.objects.filter(
            recipient_user=member.user, notification_type=NotificationType.REQUEST_APPROVED
        ).exists()

    def test_reject_request_notifies_member_with_reason(self, settings_obj, make_member, make_book):
        member = make_member()
        book = make_book()
        create_book_request(member=member, book=book)
        request = BookRequest.objects.get(member=member, book=book)
        reject_request(book_request=request, reason="Already overdue elsewhere.")
        notification = Notification.objects.get(
            recipient_user=member.user, notification_type=NotificationType.REQUEST_REJECTED
        )
        assert "Already overdue elsewhere." in notification.message

    def test_notice_published_notifies_staff_users(self):
        from apps.accounts.models import User
        from apps.core.choices import Role
        from apps.notices.models import Notice
        from ..services import notify_notice_published

        admin = User.objects.create_user("admin_test", "pass", role=Role.ADMIN)
        librarian = User.objects.create_user("lib_test", "pass", role=Role.LIBRARIAN)
        staff = User.objects.create_user("staff_test", "pass", role=Role.STAFF)
        principal = User.objects.create_user("princ_test", "pass", role=Role.PRINCIPAL)

        notice = Notice.objects.create(
            title="Important Holiday Notice",
            content="Library is closed.",
            category="Circulars",
            publish_date=timezone.localdate(),
        )

        created = notify_notice_published(notice)
        assert created == 4

        for u in [admin, librarian, staff, principal]:
            notif = Notification.objects.filter(recipient_user=u, notification_type=NotificationType.NOTICE_PUBLISHED).first()
            assert notif is not None
            assert "Important Holiday Notice" in notif.message

    def test_notice_published_staff_audience_excludes_students(self):
        from apps.accounts.models import User
        from apps.core.choices import Role
        from apps.notices.models import Notice
        from ..services import notify_notice_published

        admin = User.objects.create_user("admin_aud", "pass", role=Role.ADMIN)
        student = User.objects.create_user("student_aud", "pass", role=Role.STUDENT)

        staff_notice = Notice.objects.create(
            title="Internal Staff Only",
            content="Confidential.",
            category="Circulars",
            target_audience="Staff",
            publish_date=timezone.localdate(),
        )
        created_staff = notify_notice_published(staff_notice)
        assert created_staff == 1
        assert Notification.objects.filter(recipient_user=student, message__contains="Internal Staff Only").count() == 0
        assert Notification.objects.filter(recipient_user=admin, message__contains="Internal Staff Only").count() == 1

        all_notice = Notice.objects.create(
            title="Public Library Update",
            content="For everyone.",
            category="Circulars",
            target_audience="All",
            publish_date=timezone.localdate(),
        )
        created_all = notify_notice_published(all_notice)
        assert created_all == 2
        assert Notification.objects.filter(recipient_user=student, message__contains="Public Library Update").count() == 1
        assert Notification.objects.filter(recipient_user=admin, message__contains="Public Library Update").count() == 1

    def test_sweep_live_notices_idempotent(self):
        from apps.accounts.models import User
        from apps.core.choices import Role
        from apps.notices.models import Notice
        from ..services import sweep_live_notices

        User.objects.create_user("admin_sweep", "pass", role=Role.ADMIN)
        Notice.objects.create(
            title="Exam Schedule",
            content="Details inside.",
            category="Examinations",
            publish_date=timezone.localdate(),
        )

        created1 = sweep_live_notices()
        assert created1 >= 1
        created2 = sweep_live_notices()
        assert created2 == 0

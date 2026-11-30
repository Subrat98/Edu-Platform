"""
notify() is called explicitly from other apps' service functions right next
to the state change it describes (issue_book, return_book, approve_request,
promote_next_reservation, ...) rather than via Django signals — see the
backend plan's Notifications section for why: signals fire on every save,
including seed-data loads and admin-site edits, which would spam
notifications and obscure which code path triggered them.
"""
from django.contrib.contenttypes.models import ContentType
from django.utils import timezone

from .models import Notification, NotificationType


def notify(*, recipient_user, notification_type, message, related_object=None):
    if recipient_user is None:
        return None
    content_type = None
    object_id = None
    if related_object is not None:
        content_type = ContentType.objects.get_for_model(related_object)
        object_id = related_object.pk
    return Notification.objects.create(
        recipient_user=recipient_user,
        notification_type=notification_type,
        message=message,
        related_content_type=content_type,
        related_object_id=object_id,
    )


def notify_member(*, member, notification_type, message, related_object=None):
    """Resolves a Member's linked User (if any — e.g. deleted account) and
    notifies them. A member with no linked User is silently skipped."""
    user = getattr(member, "user", None)
    if user is None:
        return None
    return notify(
        recipient_user=user,
        notification_type=notification_type,
        message=message,
        related_object=related_object,
    )


def notify_notice_published(notice) -> int:
    """Creates a NOTICE_PUBLISHED notification for appropriate users:
    - If target_audience is 'Staff': goes only to staff users (admin, librarian, staff, principal).
    - If target_audience is 'All': goes to all active users (staff, librarian, principal, admin, students).
    """
    from apps.accounts.models import User
    from apps.core.choices import STAFF_ROLES, UserStatus
    from django.db import transaction

    today = timezone.localdate()
    if notice.publish_date > today:
        return 0
    if notice.expiry_date and notice.expiry_date < today:
        return 0

    if getattr(notice, "target_audience", "All") == "Staff":
        recipient_users = list(User.objects.filter(role__in=STAFF_ROLES, status=UserStatus.ACTIVE))
    else:
        recipient_users = list(User.objects.filter(status=UserStatus.ACTIVE))

    content_type = ContentType.objects.get_for_model(notice)

    created_count = 0
    with transaction.atomic():
        already_notified_user_ids = set(
            Notification.objects.filter(
                notification_type=NotificationType.NOTICE_PUBLISHED,
                related_content_type=content_type,
                related_object_id=notice.id,
            ).values_list("recipient_user_id", flat=True)
        )

        for user in recipient_users:
            if user.id not in already_notified_user_ids:
                Notification.objects.create(
                    recipient_user=user,
                    notification_type=NotificationType.NOTICE_PUBLISHED,
                    message=f'New notice published: "{notice.title}"',
                    related_content_type=content_type,
                    related_object_id=notice.id,
                )
                already_notified_user_ids.add(user.id)
                created_count += 1
    return created_count


def sweep_live_notices() -> int:
    """Sweeps all live notices and ensures notifications exist for all staff users."""
    from apps.notices.models import Notice

    total_created = 0
    for notice in Notice.objects.live():
        total_created += notify_notice_published(notice)
    return total_created

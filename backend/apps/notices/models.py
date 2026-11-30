import uuid

from django.db import models
from django.utils import timezone


class NoticeCategory(models.TextChoices):
    ADMISSIONS = "Admissions", "Admissions"
    EXAMINATIONS = "Examinations", "Examinations"
    EVENTS = "Events", "Events"
    CIRCULARS = "Circulars", "Circulars"
    LIBRARY_NOTICES = "Library Notices", "Library Notices"


class TargetAudience(models.TextChoices):
    ALL = "All", "All"
    STAFF = "Staff", "Staff"


class NoticeQuerySet(models.QuerySet):
    def live(self):
        today = timezone.localdate()
        return self.filter(publish_date__lte=today).filter(
            models.Q(expiry_date__isnull=True) | models.Q(expiry_date__gte=today)
        )


class Notice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    content = models.TextField()
    category = models.CharField(max_length=30, choices=NoticeCategory.choices)
    target_audience = models.CharField(
        max_length=10,
        choices=TargetAudience.choices,
        default=TargetAudience.ALL,
    )
    publish_date = models.DateField()
    expiry_date = models.DateField(blank=True, null=True)
    created_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, related_name="notices"
    )
    is_default = models.BooleanField(default=False)

    objects = NoticeQuerySet.as_manager()

    class Meta:
        ordering = ["-publish_date"]

    def __str__(self):
        return self.title

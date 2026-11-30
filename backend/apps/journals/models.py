import uuid

from django.db import models

from apps.catalogue.models import BookClassification


class JournalPublishStatus(models.TextChoices):
    DRAFT = "Draft", "Draft"
    PUBLISHED = "Published", "Published"


class Journal(models.Model):
    """E-book/e-journal catalogue, separate from the physical Book catalogue
    per the frontend's own type split (src/types/journal.ts)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    author = models.CharField(max_length=255)
    classification = models.CharField(max_length=30, choices=BookClassification.choices)
    file = models.FileField(upload_to="journals/")
    file_size = models.PositiveIntegerField(
        blank=True, null=True, help_text="Bytes, derived from the uploaded file on save — never trusted from the client."
    )
    publish_status = models.CharField(
        max_length=20, choices=JournalPublishStatus.choices, default=JournalPublishStatus.DRAFT
    )
    description = models.TextField(blank=True, null=True)
    uploaded_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, related_name="journals"
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)
    published_at = models.DateTimeField(blank=True, null=True)
    download_count = models.PositiveIntegerField(default=0)
    view_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-uploaded_at"]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if self.file:
            try:
                self.file_size = self.file.size
            except (ValueError, OSError):
                pass
        super().save(*args, **kwargs)


class JournalView(models.Model):
    """Tracks unique user views per journal to prevent duplicate view increments."""

    journal = models.ForeignKey(Journal, on_delete=models.CASCADE, related_name="user_views")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="journal_views")
    viewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["journal", "user"], name="unique_journal_user_view")
        ]

    def __str__(self):
        return f"{self.user} viewed {self.journal}"


class JournalDownload(models.Model):
    """Tracks unique user downloads per journal to prevent duplicate download increments."""

    journal = models.ForeignKey(Journal, on_delete=models.CASCADE, related_name="user_downloads")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="journal_downloads")
    downloaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["journal", "user"], name="unique_journal_user_download")
        ]

    def __str__(self):
        return f"{self.user} downloaded {self.journal}"

from datetime import time

from django.db import models


class LibrarySettings(models.Model):
    """Singleton configuration row — see src/types/settings.ts and
    src/utils/validators/settingsSchema.ts. Always loaded via `load()`,
    which get_or_creates the single row with pk=1."""

    loan_period_days = models.PositiveSmallIntegerField(default=14)
    max_concurrent_loans = models.PositiveSmallIntegerField(default=3)
    max_renewals_per_loan = models.PositiveSmallIntegerField(default=1)
    fine_per_day = models.DecimalField(max_digits=6, decimal_places=2, default=2)
    max_fine_per_book = models.DecimalField(max_digits=8, decimal_places=2, default=200)
    block_fine_threshold = models.DecimalField(max_digits=8, decimal_places=2, default=100)
    block_overdue_days = models.PositiveSmallIntegerField(default=30)
    reservation_hold_days = models.PositiveSmallIntegerField(default=3)
    due_reminder_lead_days = models.PositiveSmallIntegerField(default=2)
    working_hours_open = models.TimeField(default=time(9, 0))
    working_hours_close = models.TimeField(default=time(17, 0))
    academic_year = models.CharField(max_length=20, default="2025-26")
    college_name = models.CharField(max_length=255, default="Pathani Samanta College")
    college_address = models.CharField(max_length=255, blank=True, default="Pathani Samanta College, Khandapara, Nayagarh District, Odisha, PIN 752054")
    college_phone = models.CharField(max_length=50, blank=True, default="+91 674 247 2210")
    college_alt_phone = models.CharField(max_length=50, blank=True, default="+91 674 247 2211")
    college_email = models.EmailField(blank=True, default="info@pathanisamantacollege.ac.in")
    library_email = models.EmailField(blank=True, default="library@pathanisamantacollege.ac.in")
    office_hours = models.CharField(max_length=100, blank=True, default="Monday – Saturday, 10:00 AM – 5:00 PM")

    class Meta:
        verbose_name = "Library settings"
        verbose_name_plural = "Library settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        # Singleton: there is always exactly one settings row.
        pass

    @classmethod
    def load(cls) -> "LibrarySettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Library Settings"

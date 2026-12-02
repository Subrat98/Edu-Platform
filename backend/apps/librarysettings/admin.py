from django.contrib import admin

from apps.librarysettings.models import LibrarySettings


@admin.register(LibrarySettings)
class LibrarySettingsAdmin(admin.ModelAdmin):
    list_display = ("college_name", "loan_period_days", "fine_per_day", "max_concurrent_loans")

    def has_add_permission(self, request):
        return not LibrarySettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False

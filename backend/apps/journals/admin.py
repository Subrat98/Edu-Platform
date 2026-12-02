from django.contrib import admin

from .models import Journal


@admin.register(Journal)
class JournalAdmin(admin.ModelAdmin):
    list_display = ("title", "author", "classification", "publish_status", "download_count")
    list_filter = ("classification", "publish_status")
    search_fields = ("title", "author")

from django.contrib import admin

from .models import Notice


@admin.register(Notice)
class NoticeAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "publish_date", "expiry_date", "is_default")
    list_filter = ("category", "is_default")
    search_fields = ("title", "content")

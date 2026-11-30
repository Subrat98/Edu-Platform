from django.contrib import admin

from .models import Member, MemberBlockOverride


@admin.register(Member)
class MemberAdmin(admin.ModelAdmin):
    list_display = ("member_id", "name", "roll_number", "department", "status")
    search_fields = ("member_id", "name", "roll_number", "email")
    list_filter = ("department", "status")


@admin.register(MemberBlockOverride)
class MemberBlockOverrideAdmin(admin.ModelAdmin):
    list_display = ("member", "overridden_by_name", "overridden_at")
    readonly_fields = ("overridden_at",)

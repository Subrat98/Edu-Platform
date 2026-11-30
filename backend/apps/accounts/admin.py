from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .forms import UserChangeForm, UserCreationForm
from .models import PasswordResetToken, PermissionMatrixEntry, User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    model = User
    form = UserChangeForm
    add_form = UserCreationForm
    list_display = ("username", "name", "role", "status", "is_staff", "last_login")
    list_filter = ("role", "status", "is_staff")
    search_fields = ("username", "name", "email")
    ordering = ("name",)
    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("Profile", {"fields": ("name", "role", "status", "email", "phone", "avatar", "member")}),
        ("Permissions", {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Important dates", {"fields": ("last_login", "created_at")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("username", "name", "role", "password1", "password2")}),
    )
    readonly_fields = ("created_at",)


@admin.register(PermissionMatrixEntry)
class PermissionMatrixEntryAdmin(admin.ModelAdmin):
    list_display = ("role", "module", "action")
    list_filter = ("role", "module", "action")


@admin.register(PasswordResetToken)
class PasswordResetTokenAdmin(admin.ModelAdmin):
    list_display = ("user", "created_at", "expires_at", "used_at")
    readonly_fields = ("token", "created_at")

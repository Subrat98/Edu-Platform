import uuid
from datetime import timedelta

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone

from apps.core.choices import Action, Module, Role, UserStatus

username_validator = RegexValidator(
    regex=r"^[a-zA-Z0-9._-]{3,30}$",
    message="Username must be 3-30 characters: letters, numbers, dots, underscores, or hyphens.",
)


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, username, password, **extra_fields):
        if not username:
            raise ValueError("Username is required.")
        user = self.model(username=username, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, username, password=None, **extra_fields):
        extra_fields.setdefault("role", Role.STAFF)
        extra_fields.setdefault("status", UserStatus.ACTIVE)
        extra_fields.setdefault("name", username)
        return self._create_user(username, password, **extra_fields)

    def create_superuser(self, username, password=None, **extra_fields):
        extra_fields.setdefault("role", Role.ADMIN)
        extra_fields.setdefault("status", UserStatus.ACTIVE)
        extra_fields.setdefault("name", username)
        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = True
        return self._create_user(username, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Staff/admin/student login identity — see src/types/user.ts. Distinct
    from `members.Member` (the library patron record); a student User links
    to its Member via `member`. Passwords are always hashed (Django's
    built-in hasher) — the frontend demo's plaintext storage is not ported."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=30, unique=True, validators=[username_validator])
    name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, choices=Role.choices)
    status = models.CharField(max_length=20, choices=UserStatus.choices, default=UserStatus.ACTIVE)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=15, blank=True, null=True)
    address = models.CharField(max_length=255, blank=True, default="")
    avatar = models.ImageField(upload_to="avatars/", blank=True, null=True)
    member = models.OneToOneField(
        "members.Member", on_delete=models.SET_NULL, null=True, blank=True, related_name="user"
    )
    groups = models.ManyToManyField(
        "auth.Group", blank=True, related_name="lms_user_set", related_query_name="lms_user"
    )
    user_permissions = models.ManyToManyField(
        "auth.Permission", blank=True, related_name="lms_user_permissions_set", related_query_name="lms_user"
    )
    # Set when a student account is auto-provisioned with a random password
    # (see accounts.services.ensure_student_user_for_member) or an admin
    # resets a password on someone's behalf — forces a change-password step
    # on next login rather than shipping the frontend demo's reusable
    # hardcoded passwords.
    must_change_password = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    # Django admin-site plumbing — orthogonal to `role`. A role='librarian'
    # app user does NOT get /django-admin/ access via this; only real
    # superusers do (see apps/accounts/admin.py / apps.core.permissions docstring).
    is_staff = models.BooleanField(default=False)
    # Kept in sync with `status` in save() below — a real field (rather than
    # a derived property) because Django's auth machinery (admin forms,
    # ModelBackend, SimpleJWT) expects to read/write a concrete `is_active`.
    is_active = models.BooleanField(default=True)

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["name", "role"]

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.username})"

    def save(self, *args, **kwargs):
        self.is_active = self.status == UserStatus.ACTIVE
        super().save(*args, **kwargs)


class PermissionMatrixEntry(models.Model):
    """Normalized role x module x action grant — persisted, admin-editable
    equivalent of buildDefaultMatrix() in src/access/permissions.ts. Seeded
    by a data migration (see migrations/0002_seed_permission_matrix.py)."""

    role = models.CharField(max_length=20, choices=Role.choices)
    module = models.CharField(max_length=30, choices=Module.choices)
    action = models.CharField(max_length=10, choices=Action.choices)

    class Meta:
        unique_together = ("role", "module", "action")
        verbose_name_plural = "Permission matrix entries"
        indexes = [models.Index(fields=["role", "module"])]

    def __str__(self):
        return f"{self.role}:{self.module}:{self.action}"


class PasswordResetToken(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_tokens")
    token = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["token"])]

    @classmethod
    def issue(cls, user: User, ttl_hours: int = 24) -> "PasswordResetToken":
        import secrets

        return cls.objects.create(
            user=user,
            token=secrets.token_urlsafe(32),
            expires_at=timezone.now() + timedelta(hours=ttl_hours),
        )

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and self.expires_at > timezone.now()

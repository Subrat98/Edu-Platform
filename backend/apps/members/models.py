import uuid

from django.core.validators import RegexValidator
from django.db import models

from apps.core.choices import Role

phone_validator = RegexValidator(regex=r"^\d{10}$", message="Phone number must be exactly 10 digits.")


class MemberDepartment(models.TextChoices):
    SCIENCE = "Science", "Science"
    COMMERCE = "Commerce", "Commerce"
    ARTS = "Arts", "Arts"
    ADMINISTRATION = "Administration", "Administration"
    LIBRARY = "Library", "Library"
    GENERAL = "General", "General"


class MemberStatus(models.TextChoices):
    ACTIVE = "Active", "Active"
    INACTIVE = "Inactive", "Inactive"
    SUSPENDED = "Suspended", "Suspended"


class Member(models.Model):
    """A library patron record (student, staff, principal, librarian, or admin)
    — see src/types/member.ts. Distinct from `accounts.User` (the login identity);
    linked via User.member (e.g. apps.accounts.services.ensure_user_for_member)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member_id = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)
    roll_number = models.CharField(max_length=50, unique=True)
    department = models.CharField(max_length=30, choices=MemberDepartment.choices)
    academic_year = models.CharField(max_length=20, blank=True, null=True)
    email = models.EmailField()
    phone = models.CharField(max_length=15, blank=True, default="")
    status = models.CharField(max_length=20, choices=MemberStatus.choices, default=MemberStatus.ACTIVE)
    join_date = models.DateField(auto_now_add=True)
    avatar = models.ImageField(upload_to="member_avatars/", blank=True, null=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["department"]),
            models.Index(fields=["role"]),
        ]

    def __str__(self):
        return f"{self.member_id} - {self.name} ({self.role})"


class MemberBlockOverride(models.Model):
    """Current active manual override of an auto-block, see
    members.services.evaluate_block_status. A real audit-record model
    (not an embedded JSON field) so it stays queryable/filterable and a
    presence check is a plain `exists()` rather than a JSON-null check."""

    member = models.OneToOneField(Member, on_delete=models.CASCADE, related_name="block_override")
    overridden_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, related_name="+"
    )
    overridden_by_name = models.CharField(max_length=150)
    reason = models.TextField()
    overridden_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Override for {self.member.member_id}"

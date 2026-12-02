"""
Service layer for account/auth business rules, ported 1:1 from
src/access/accessStore.ts and src/store/authStore.ts. Kept as plain functions
returning ServiceResult (see apps/core/results.py) rather than serializer
validate() methods, so the exact rule order/wording survives the move from
the frontend's in-memory store.
"""
import secrets

from django.db import transaction
from django.utils import timezone

from apps.core.choices import Role, UserStatus
from apps.core.results import ServiceResult

from .models import PasswordResetToken, User

MIN_PASSWORD_LENGTH = 6


def ensure_single_admin_on_create(role: str) -> ServiceResult:
    if role == Role.ADMIN and User.objects.filter(role=Role.ADMIN).exists():
        return ServiceResult.failure(
            "Cannot add additional Administrator accounts. Only one Admin is permitted."
        )
    return ServiceResult.success(None)


def ensure_role_change_allowed(user: User, new_role: str) -> ServiceResult:
    if user.role == Role.ADMIN and new_role != Role.ADMIN:
        return ServiceResult.failure("The Administrator account's role cannot be changed.")
    if user.role != Role.ADMIN and new_role == Role.ADMIN:
        return ServiceResult.failure(
            "Only one Administrator account is permitted; promotion is not allowed."
        )
    return ServiceResult.success(None)


def ensure_not_last_admin(actor: User, target: User) -> ServiceResult:
    """Guards both delete and suspend: nobody may remove/suspend themself,
    and the last remaining active admin may not be removed/suspended."""
    if actor.id == target.id:
        return ServiceResult.failure("You cannot delete or suspend your own account.")
    if target.role == Role.ADMIN:
        other_active_admins_exist = (
            User.objects.filter(role=Role.ADMIN, status=UserStatus.ACTIVE)
            .exclude(id=target.id)
            .exists()
        )
        if not other_active_admins_exist:
            return ServiceResult.failure("Cannot remove the last active Administrator account.")
    return ServiceResult.success(None)


@transaction.atomic
def create_staff_user(
    *, username, password, name, role, email=None, phone=None, address="", status=UserStatus.ACTIVE
) -> ServiceResult:
    guard = ensure_single_admin_on_create(role)
    if not guard.ok:
        return guard
    if len(password) < MIN_PASSWORD_LENGTH:
        return ServiceResult.failure(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    if User.objects.filter(username=username).exists():
        return ServiceResult.failure("This username is already in use.")
    user = User.objects.create_user(
        username=username,
        password=password,
        name=name,
        role=role,
        email=email,
        phone=phone,
        address=address or "",
        status=status,
    )

    # Ensure this staff/principal/librarian user is registered as a library member so they can borrow books
    from apps.members.models import Member, MemberDepartment, MemberStatus
    from apps.members.services import _generate_member_id

    member = Member.objects.filter(roll_number=username).first()
    if not member:
        dept = (
            MemberDepartment.ADMINISTRATION
            if role in [Role.ADMIN, Role.PRINCIPAL]
            else (MemberDepartment.LIBRARY if role == Role.LIBRARIAN else MemberDepartment.GENERAL)
        )
        member = Member.objects.create(
            member_id=_generate_member_id(),
            name=name,
            role=role,
            roll_number=username,
            department=dept,
            email=email or f"{username}@pscollege.ac.in",
            phone=phone or "",
            status=MemberStatus.ACTIVE if status == UserStatus.ACTIVE else MemberStatus.INACTIVE,
        )
    user.member = member
    user.save(update_fields=["member"])

    return ServiceResult.success(user)


@transaction.atomic
def update_staff_user(*, user: User, **changes) -> ServiceResult:
    if "username" in changes and changes["username"] != user.username:
        return ServiceResult.failure("Username cannot be changed after the account is created.")

    new_role = changes.get("role", user.role)
    if new_role != user.role:
        guard = ensure_role_change_allowed(user, new_role)
        if not guard.ok:
            return guard

    new_password = changes.pop("password", None)
    changes.pop("username", None)
    for field, value in changes.items():
        setattr(user, field, value)
    if new_password:
        if len(new_password) < MIN_PASSWORD_LENGTH:
            return ServiceResult.failure(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
        user.set_password(new_password)
    user.save()

    # Keep linked member in sync
    if user.member:
        user.member.name = user.name
        user.member.role = user.role
        if user.email:
            user.member.email = user.email
        if user.phone:
            user.member.phone = user.phone
        user.member.save(update_fields=["name", "role", "email", "phone"])

    return ServiceResult.success(user)


def delete_staff_user(*, actor: User, target: User) -> ServiceResult:
    guard = ensure_not_last_admin(actor, target)
    if not guard.ok:
        return guard
    target.delete()
    return ServiceResult.success(None)


def toggle_user_status(*, actor: User, target: User) -> ServiceResult:
    if target.status == UserStatus.ACTIVE:
        guard = ensure_not_last_admin(actor, target)
        if not guard.ok:
            return guard
        target.status = UserStatus.SUSPENDED
    else:
        target.status = UserStatus.ACTIVE
    target.save(update_fields=["status", "is_active"])
    return ServiceResult.success(target)


def admin_reset_password(*, target: User, new_password: str | None = None) -> ServiceResult:
    """Admin-generated reset: either sets an explicit temporary password or
    generates a random one, and always forces a change on next login."""
    password = new_password or secrets.token_urlsafe(9)
    if len(password) < MIN_PASSWORD_LENGTH:
        return ServiceResult.failure(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    target.set_password(password)
    target.must_change_password = True
    target.save(update_fields=["password", "must_change_password"])
    return ServiceResult.success({"user": target, "temporaryPassword": password})


def change_own_password(*, user: User, current_password: str, new_password: str) -> ServiceResult:
    if not user.check_password(current_password):
        return ServiceResult.failure("Current password is incorrect.")
    if len(new_password) < MIN_PASSWORD_LENGTH:
        return ServiceResult.failure(f"New password must be at least {MIN_PASSWORD_LENGTH} characters.")
    if current_password == new_password:
        return ServiceResult.failure("New password must be different from the current password.")
    user.set_password(new_password)
    user.must_change_password = False
    user.save(update_fields=["password", "must_change_password"])
    return ServiceResult.success(user)


@transaction.atomic
def ensure_user_for_member(
    member, initial_password: str | None = None, role: str | None = None
) -> tuple[User, str | None]:
    """Auto-provisions or links a login tied to a Member record.
    Supports students, staff, librarians, principals, and admins.
    If initial_password is provided (e.g. entered in the Add Member form), uses it.
    Otherwise generates a random temporary password.

    Returns (user, temporary_password_or_None).
    """
    target_role = role or getattr(member, "role", Role.STUDENT) or Role.STUDENT
    existing = User.objects.filter(member=member).first()
    if not existing:
        # Check if user already exists with username == member.roll_number
        existing = User.objects.filter(username=member.roll_number).first()
        if existing:
            existing.member = member
            if target_role and existing.role != target_role:
                existing.role = target_role
            existing.save()

    if existing:
        if initial_password and str(initial_password).strip():
            pwd = str(initial_password).strip()
            existing.set_password(pwd)
            existing.must_change_password = False
            existing.save(update_fields=["password", "must_change_password"])
            return existing, pwd
        return existing, None

    custom_pwd = (str(initial_password).strip() if initial_password and str(initial_password).strip() else None)
    password = custom_pwd or secrets.token_urlsafe(9)
    user = User.objects.create_user(
        username=member.roll_number,
        password=password,
        name=member.name,
        role=target_role,
        email=member.email,
        phone=member.phone,
        member=member,
    )
    user.must_change_password = custom_pwd is None
    user.save(update_fields=["must_change_password"])
    return user, password


def ensure_student_user_for_member(member, initial_password: str | None = None) -> tuple[User, str | None]:
    return ensure_user_for_member(member, initial_password=initial_password, role=getattr(member, "role", Role.STUDENT))


def authenticate_login(identifier: str, password: str) -> ServiceResult:
    """Unified staff/student login — a student's username IS their roll
    number (set at provisioning time), so a single lookup covers both,
    mirroring findUserByUsernameOrRoll's effective behavior."""
    user = User.objects.filter(username=identifier).first()
    if user is None or not user.check_password(password):
        return ServiceResult.failure("Invalid username/roll number or password.")
    if user.status != UserStatus.ACTIVE:
        return ServiceResult.failure(
            f"This account is {user.get_status_display().lower()}. Contact the library administrator."
        )
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    return ServiceResult.success(user)


def issue_password_reset(*, user: User) -> PasswordResetToken:
    return PasswordResetToken.issue(user)


def confirm_password_reset(*, token: str, new_password: str) -> ServiceResult:
    reset_token = PasswordResetToken.objects.filter(token=token).first()
    if reset_token is None or not reset_token.is_valid:
        return ServiceResult.failure("This reset link is invalid or has expired.")
    if len(new_password) < MIN_PASSWORD_LENGTH:
        return ServiceResult.failure(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
    user = reset_token.user
    user.set_password(new_password)
    user.must_change_password = False
    user.save(update_fields=["password", "must_change_password"])
    reset_token.used_at = timezone.now()
    reset_token.save(update_fields=["used_at"])
    return ServiceResult.success(user)

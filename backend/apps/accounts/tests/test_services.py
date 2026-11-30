import pytest

from apps.core.choices import Role, UserStatus

from ..models import User
from ..services import (
    admin_reset_password,
    authenticate_login,
    change_own_password,
    create_staff_user,
    delete_staff_user,
    ensure_not_last_admin,
    ensure_single_admin_on_create,
    toggle_user_status,
    update_staff_user,
)

pytestmark = pytest.mark.django_db


def make_user(username="jdoe", role=Role.STAFF, status=UserStatus.ACTIVE, password="pass1234"):
    return User.objects.create_user(username=username, password=password, name=username, role=role, status=status)


class TestSingleAdminRule:
    def test_first_admin_is_allowed(self):
        assert ensure_single_admin_on_create(Role.ADMIN).ok is True

    def test_second_admin_is_rejected(self):
        make_user(username="admin1", role=Role.ADMIN)
        result = ensure_single_admin_on_create(Role.ADMIN)
        assert result.ok is False
        assert "Only one Admin" in result.error

    def test_create_staff_user_rejects_second_admin(self):
        make_user(username="admin1", role=Role.ADMIN)
        result = create_staff_user(
            username="admin2", password="pass1234", name="Admin Two", role=Role.ADMIN
        )
        assert result.ok is False
        assert User.objects.filter(username="admin2").count() == 0

    def test_create_staff_user_rejects_duplicate_username(self):
        make_user(username="jdoe")
        result = create_staff_user(username="jdoe", password="pass1234", name="Jane Doe", role=Role.STAFF)
        assert result.ok is False
        assert "already in use" in result.error

    def test_create_staff_user_rejects_short_password(self):
        result = create_staff_user(username="newbie", password="abc", name="Newbie", role=Role.STAFF)
        assert result.ok is False


class TestLastAdminGuard:
    def test_cannot_act_on_self(self):
        admin = make_user(username="admin1", role=Role.ADMIN)
        result = ensure_not_last_admin(admin, admin)
        assert result.ok is False
        assert "own account" in result.error

    def test_cannot_remove_last_active_admin(self):
        admin = make_user(username="admin1", role=Role.ADMIN)
        staff = make_user(username="staff1", role=Role.STAFF)
        result = ensure_not_last_admin(staff, admin)
        assert result.ok is False
        assert "last active Administrator" in result.error

    def test_can_remove_admin_if_another_active_admin_exists(self):
        admin1 = make_user(username="admin1", role=Role.ADMIN)
        make_user(username="admin2", role=Role.ADMIN)
        staff = make_user(username="staff1", role=Role.STAFF)
        result = ensure_not_last_admin(staff, admin1)
        assert result.ok is True

    def test_delete_staff_user_blocked_for_last_admin(self):
        admin = make_user(username="admin1", role=Role.ADMIN)
        staff = make_user(username="staff1", role=Role.STAFF)
        result = delete_staff_user(actor=staff, target=admin)
        assert result.ok is False
        assert User.objects.filter(username="admin1").exists()

    def test_toggle_status_blocked_for_last_active_admin(self):
        admin = make_user(username="admin1", role=Role.ADMIN)
        staff = make_user(username="staff1", role=Role.STAFF)
        result = toggle_user_status(actor=staff, target=admin)
        assert result.ok is False
        admin.refresh_from_db()
        assert admin.status == UserStatus.ACTIVE

    def test_toggle_status_suspends_and_reactivates_non_admin(self):
        actor = make_user(username="admin1", role=Role.ADMIN)
        target = make_user(username="staff1", role=Role.STAFF)
        result = toggle_user_status(actor=actor, target=target)
        assert result.ok is True
        target.refresh_from_db()
        assert target.status == UserStatus.SUSPENDED
        assert target.is_active is False

        result = toggle_user_status(actor=actor, target=target)
        assert result.ok is True
        target.refresh_from_db()
        assert target.status == UserStatus.ACTIVE
        assert target.is_active is True


class TestRoleChangeRules:
    def test_update_cannot_change_username(self):
        user = make_user(username="jdoe")
        result = update_staff_user(user=user, username="newname")
        assert result.ok is False

    def test_update_cannot_promote_to_admin(self):
        user = make_user(username="staff1", role=Role.STAFF)
        result = update_staff_user(user=user, role=Role.ADMIN)
        assert result.ok is False

    def test_update_cannot_demote_admin(self):
        admin = make_user(username="admin1", role=Role.ADMIN)
        result = update_staff_user(user=admin, role=Role.STAFF)
        assert result.ok is False


class TestPasswordFlows:
    def test_change_own_password_requires_correct_current_password(self):
        user = make_user(password="correct-pass")
        result = change_own_password(user=user, current_password="wrong", new_password="new-pass-1")
        assert result.ok is False

    def test_change_own_password_rejects_same_password(self):
        user = make_user(password="correct-pass")
        result = change_own_password(user=user, current_password="correct-pass", new_password="correct-pass")
        assert result.ok is False

    def test_change_own_password_success_clears_must_change_flag(self):
        user = make_user(password="correct-pass")
        user.must_change_password = True
        user.save(update_fields=["must_change_password"])
        result = change_own_password(user=user, current_password="correct-pass", new_password="new-pass-1")
        assert result.ok is True
        user.refresh_from_db()
        assert user.check_password("new-pass-1")
        assert user.must_change_password is False

    def test_admin_reset_password_generates_temp_password_and_forces_change(self):
        target = make_user()
        result = admin_reset_password(target=target)
        assert result.ok is True
        assert result.data["temporaryPassword"]
        target.refresh_from_db()
        assert target.must_change_password is True
        assert target.check_password(result.data["temporaryPassword"])


class TestAuthenticateLogin:
    def test_login_success(self):
        make_user(username="jdoe", password="pass1234")
        result = authenticate_login("jdoe", "pass1234")
        assert result.ok is True
        assert result.data.username == "jdoe"

    def test_login_wrong_password(self):
        make_user(username="jdoe", password="pass1234")
        result = authenticate_login("jdoe", "wrong")
        assert result.ok is False

    def test_login_unknown_user(self):
        result = authenticate_login("ghost", "whatever")
        assert result.ok is False

    def test_login_rejects_suspended_account(self):
        make_user(username="jdoe", password="pass1234", status=UserStatus.SUSPENDED)
        result = authenticate_login("jdoe", "pass1234")
        assert result.ok is False
        assert "suspended" in result.error

import pytest
from rest_framework.test import APIClient

from apps.core.choices import Role, UserStatus

from ..models import User

pytestmark = pytest.mark.django_db


def make_user(username, role, password="pass1234"):
    return User.objects.create_user(username=username, password=password, name=username, role=role)


@pytest.fixture
def client():
    return APIClient()


def auth_headers(client, username, password):
    response = client.post("/api/auth/login/", {"identifier": username, "password": password}, format="json")
    assert response.status_code == 200, response.data
    token = response.data["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return response


class TestLoginEndpoint:
    def test_login_success_returns_access_token_and_sets_refresh_cookie(self, client):
        make_user("jdoe", Role.STAFF)
        response = client.post("/api/auth/login/", {"identifier": "jdoe", "password": "pass1234"}, format="json")
        assert response.status_code == 200
        assert "access" in response.data
        assert response.data["user"]["username"] == "jdoe"
        assert "lms_refresh_token" in response.cookies

    def test_login_bad_password_is_401(self, client):
        make_user("jdoe", Role.STAFF)
        response = client.post("/api/auth/login/", {"identifier": "jdoe", "password": "wrong"}, format="json")
        assert response.status_code == 401

    def test_login_suspended_account_is_403(self, client):
        user = make_user("jdoe", Role.STAFF)
        user.status = UserStatus.SUSPENDED
        user.save(update_fields=["status"])
        response = client.post("/api/auth/login/", {"identifier": "jdoe", "password": "pass1234"}, format="json")
        assert response.status_code == 403

    def test_refresh_requires_cookie(self, client):
        response = client.post("/api/auth/refresh/")
        assert response.status_code == 401

    def test_full_login_refresh_logout_cycle(self, client):
        make_user("jdoe", Role.STAFF)
        login_response = client.post(
            "/api/auth/login/", {"identifier": "jdoe", "password": "pass1234"}, format="json"
        )
        assert login_response.status_code == 200

        refresh_response = client.post("/api/auth/refresh/")
        assert refresh_response.status_code == 200
        assert "access" in refresh_response.data

        client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh_response.data['access']}")
        logout_response = client.post("/api/auth/logout/")
        assert logout_response.status_code == 204


class TestChangePassword:
    def test_requires_authentication(self, client):
        response = client.post("/api/auth/change-password/", {"currentPassword": "a", "newPassword": "b" * 6})
        assert response.status_code == 401

    def test_success(self, client):
        make_user("jdoe", Role.STAFF)
        auth_headers(client, "jdoe", "pass1234")
        response = client.post(
            "/api/auth/change-password/",
            {"currentPassword": "pass1234", "newPassword": "newpass1"},
            format="json",
        )
        assert response.status_code == 200


class TestUserManagementPermissions:
    def test_staff_role_cannot_list_users(self, client):
        make_user("staff1", Role.STAFF)
        auth_headers(client, "staff1", "pass1234")
        response = client.get("/api/users/")
        assert response.status_code == 403

    def test_admin_can_list_users(self, client):
        make_user("admin1", Role.ADMIN)
        auth_headers(client, "admin1", "pass1234")
        response = client.get("/api/users/")
        assert response.status_code == 200

    def test_librarian_can_create_staff_user(self, client):
        make_user("librarian1", Role.LIBRARIAN)
        auth_headers(client, "librarian1", "pass1234")
        response = client.post(
            "/api/users/",
            {"username": "newstaff", "password": "pass1234", "name": "New Staff", "role": "staff"},
            format="json",
        )
        assert response.status_code == 201, response.data
        assert response.data["username"] == "newstaff"

    def test_cannot_create_admin_via_api(self, client):
        make_user("admin1", Role.ADMIN)
        auth_headers(client, "admin1", "pass1234")
        response = client.post(
            "/api/users/",
            {"username": "admin2", "password": "pass1234", "name": "Admin Two", "role": "admin"},
            format="json",
        )
        assert response.status_code == 400

    def test_anonymous_cannot_access_users(self, client):
        response = client.get("/api/users/")
        assert response.status_code == 401


class TestLibrarySettingsPermission:
    def test_staff_cannot_edit_settings(self, client):
        make_user("staff1", Role.STAFF)
        auth_headers(client, "staff1", "pass1234")
        response = client.get("/api/settings/")
        assert response.status_code == 403

    def test_principal_has_no_settings_access(self, client):
        # buildDefaultMatrix() grants principal no `librarySettings` entry at
        # all (not even view) — see src/access/permissions.ts.
        make_user("principal1", Role.PRINCIPAL)
        auth_headers(client, "principal1", "pass1234")
        get_response = client.get("/api/settings/")
        assert get_response.status_code == 403
        put_response = client.put("/api/settings/", {"loanPeriodDays": 20}, format="json")
        assert put_response.status_code == 403

    def test_librarian_can_view_and_edit_settings(self, client):
        make_user("librarian1", Role.LIBRARIAN)
        auth_headers(client, "librarian1", "pass1234")
        get_response = client.get("/api/settings/")
        assert get_response.status_code == 200
        payload = dict(get_response.data)
        payload["loanPeriodDays"] = 15
        put_response = client.put("/api/settings/", payload, format="json")
        assert put_response.status_code == 200
        assert put_response.data["loanPeriodDays"] == 15

    def test_admin_can_view_and_edit_settings(self, client):
        make_user("admin1", Role.ADMIN)
        auth_headers(client, "admin1", "pass1234")
        get_response = client.get("/api/settings/")
        assert get_response.status_code == 200
        payload = dict(get_response.data)
        payload["loanPeriodDays"] = 21
        put_response = client.put("/api/settings/", payload, format="json")
        assert put_response.status_code == 200
        assert put_response.data["loanPeriodDays"] == 21


class TestPermissionMatrixEndpoint:
    def test_any_authenticated_role_can_read_the_matrix(self, client):
        # Every role needs to read the (non-sensitive) matrix client-side to
        # drive its own UI, even roles like staff/principal/student that
        # can't edit it.
        make_user("staff1", Role.STAFF)
        auth_headers(client, "staff1", "pass1234")
        response = client.get("/api/settings/permission-matrix/")
        assert response.status_code == 200
        assert len(response.data) > 0

    def test_anonymous_cannot_read_the_matrix(self, client):
        assert client.get("/api/settings/permission-matrix/").status_code == 401

    def test_staff_cannot_edit_the_matrix(self, client):
        make_user("staff1", Role.STAFF)
        auth_headers(client, "staff1", "pass1234")
        response = client.put("/api/settings/permission-matrix/", [], format="json")
        assert response.status_code == 403

    def test_admin_can_edit_the_matrix(self, client):
        make_user("admin1", Role.ADMIN)
        auth_headers(client, "admin1", "pass1234")
        response = client.put(
            "/api/settings/permission-matrix/",
            [{"role": "staff", "module": "books", "action": "view"}],
            format="json",
        )
        assert response.status_code == 200
        assert response.data == [{"role": "staff", "module": "books", "action": "view"}]


class TestMeEndpoint:
    def test_returns_current_user(self, client):
        make_user("staff1", Role.STAFF)
        auth_headers(client, "staff1", "pass1234")
        response = client.get("/api/auth/me/")
        assert response.status_code == 200
        assert response.data["username"] == "staff1"
        assert response.data["role"] == "staff"

    def test_requires_authentication(self, client):
        assert client.get("/api/auth/me/").status_code == 401

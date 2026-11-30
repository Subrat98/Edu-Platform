import io

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.choices import Role

from ..services import create_member

pytestmark = pytest.mark.django_db


def make_user(username, role, password="pass1234"):
    return User.objects.create_user(username=username, password=password, name=username, role=role)


@pytest.fixture
def client():
    return APIClient()


def login(client, username, password="pass1234"):
    response = client.post("/api/auth/login/", {"identifier": username, "password": password}, format="json")
    assert response.status_code == 200, response.data
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")


MEMBER_PAYLOAD = {
    "name": "New Student",
    "rollNumber": "2026300",
    "department": "Commerce",
    "email": "new@example.com",
    "phone": "9876500010",
}


class TestMemberPermissions:
    def test_staff_cannot_view_members(self, client):
        # buildDefaultMatrix() gives `staff` no `members` entry at all.
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/members/").status_code == 403

    def test_admin_can_create_member(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.post("/api/members/", MEMBER_PAYLOAD, format="json")
        assert response.status_code == 201, response.data
        assert response.data["memberId"].startswith("MEM-")

    def test_librarian_can_create_member(self, client):
        make_user("librarian1", Role.LIBRARIAN)
        login(client, "librarian1")
        response = client.post("/api/members/", MEMBER_PAYLOAD, format="json")
        assert response.status_code == 201, response.data
        assert response.data["memberId"].startswith("MEM-")

    def test_anonymous_cannot_access_members(self, client):
        assert client.get("/api/members/").status_code == 401


class TestMemberBlockEndpoints:
    def test_block_status_endpoint(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        result = create_member(
            name="Block Test", roll_number="2026301", department="Arts", email="block@example.com", phone="9876500011"
        )
        member_id = result.data["member"].id
        response = client.get(f"/api/members/{member_id}/block-status/")
        assert response.status_code == 200
        assert response.data["isBlocked"] is False
        assert response.data["override"] is None

    def test_block_status_includes_override_details(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        result = create_member(
            name="Override Details Test",
            roll_number="2026304",
            department="Arts",
            email="od@example.com",
            phone="9876500014",
        )
        member_id = result.data["member"].id
        client.post(f"/api/members/{member_id}/override-block/", {"reason": "Verified in person."}, format="json")

        response = client.get(f"/api/members/{member_id}/block-status/")
        assert response.status_code == 200
        assert response.data["override"]["reason"] == "Verified in person."
        assert response.data["override"]["overriddenByName"] == "admin1"

    def test_override_block_requires_reason(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        result = create_member(
            name="Override Test", roll_number="2026302", department="Arts", email="o@example.com", phone="9876500012"
        )
        member_id = result.data["member"].id
        response = client.post(f"/api/members/{member_id}/override-block/", {}, format="json")
        assert response.status_code == 400

    def test_override_then_clear(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        result = create_member(
            name="Override Test 2", roll_number="2026303", department="Arts", email="o2@example.com", phone="9876500013"
        )
        member_id = result.data["member"].id

        override_response = client.post(
            f"/api/members/{member_id}/override-block/", {"reason": "Verified in person."}, format="json"
        )
        assert override_response.status_code == 200

        clear_response = client.delete(f"/api/members/{member_id}/override-block/")
        assert clear_response.status_code == 204


class TestMemberBulkImport:
    def test_bulk_import_endpoint(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        csv_content = "name,rollNumber,department,email,phone\nImported,2026400,Science,imp@example.com,9876500020\n"
        upload = io.BytesIO(csv_content.encode("utf-8"))
        upload.name = "members.csv"
        response = client.post("/api/members/bulk-import/", {"file": upload}, format="multipart")
        assert response.status_code == 200
        assert response.data["created"] == 1

    def test_bulk_import_requires_file(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.post("/api/members/bulk-import/", {}, format="multipart")
        assert response.status_code == 400


class TestMemberExport:
    def test_export_csv(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        client.post("/api/members/", MEMBER_PAYLOAD, format="json")
        response = client.get("/api/members/export/")
        assert response.status_code == 200
        assert response["Content-Type"] == "text/csv"


class TestMemberDelete:
    def test_admin_can_delete_member(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_res = client.post("/api/members/", {**MEMBER_PAYLOAD, "rollNumber": "2026888"}, format="json")
        assert create_res.status_code == 201
        member_id = create_res.data["id"]

        del_res = client.delete(f"/api/members/{member_id}/")
        assert del_res.status_code == 204
        assert client.get(f"/api/members/{member_id}/").status_code == 404

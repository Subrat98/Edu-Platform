from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.choices import Role

from ..models import Notice

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def make_user(username, role, password="pass1234"):
    return User.objects.create_user(username=username, password=password, name=username, role=role)


def login(client, username, password="pass1234"):
    response = client.post("/api/auth/login/", {"identifier": username, "password": password}, format="json")
    assert response.status_code == 200, response.data
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")


NOTICE_PAYLOAD = {
    "title": "Library closed",
    "content": "The library will be closed for maintenance.",
    "category": "Circulars",
    "publishDate": "2026-01-01",
}


class TestNoticePermissions:
    def test_staff_can_view_but_not_create(self, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/notices/").status_code == 200
        assert client.post("/api/notices/", NOTICE_PAYLOAD, format="json").status_code == 403

    def test_admin_can_create_notice(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.post("/api/notices/", NOTICE_PAYLOAD, format="json")
        assert response.status_code == 201, response.data
        assert response.data["createdBy"] is not None

    def test_notice_creation_notifies_staff_and_updates_unread_count(self, client):
        admin = make_user("admin_notif", Role.ADMIN)
        staff = make_user("staff_notif", Role.STAFF)

        login(client, "admin_notif")
        today = timezone.localdate().isoformat()
        payload = {
            "title": "Semester Break Announced",
            "content": "Library timings will change.",
            "category": "Circulars",
            "publishDate": today,
        }
        res = client.post("/api/notices/", payload, format="json")
        assert res.status_code == 201

        # Check notifications for staff user
        login(client, "staff_notif")
        count_res = client.get("/api/notifications/unread-count/")
        assert count_res.status_code == 200
        assert count_res.data["count"] >= 1

        notif_list = client.get("/api/notifications/")
        assert notif_list.status_code == 200
        titles = [n["message"] for n in notif_list.data["results"]]
        assert any("Semester Break Announced" in m for m in titles)


class TestLiveNotices:
    def test_live_excludes_future_and_expired_notices(self, client):
        today = timezone.localdate()
        Notice.objects.create(
            title="Past notice",
            content="x",
            category="Circulars",
            publish_date=today - timedelta(days=10),
            expiry_date=today - timedelta(days=1),
        )
        live_notice = Notice.objects.create(
            title="Live notice", content="x", category="Circulars", publish_date=today
        )
        Notice.objects.create(
            title="Future notice", content="x", category="Circulars", publish_date=today + timedelta(days=5)
        )

        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        response = client.get("/api/notices/live/")
        assert response.status_code == 200
        titles = [n["title"] for n in response.data]
        assert titles == [live_notice.title]

    def test_live_falls_back_to_default_notice_when_none_are_live(self, client):
        today = timezone.localdate()
        # Not live: publish_date is in the future.
        Notice.objects.create(
            title="Default notice",
            content="Welcome",
            category="Circulars",
            publish_date=today + timedelta(days=1),
            is_default=True,
        )
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        response = client.get("/api/notices/live/")
        assert response.status_code == 200
        assert len(response.data) == 1
        assert response.data[0]["title"] == "Default notice"

    def test_student_can_see_live_notices_without_module_grant(self, make_member_fn, client):
        member = make_member_fn()
        Notice.objects.create(title="For students", content="x", category="Circulars", publish_date=timezone.localdate())

        student_user = User.objects.get(member=member)
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        response = client.get("/api/notices/live/")
        assert response.status_code == 200
        assert len(response.data) == 1

    def test_staff_notice_hidden_from_live_endpoint(self, client):
        Notice.objects.create(
            title="Internal Staff Notice",
            content="Only for staff",
            category="Circulars",
            target_audience="Staff",
            publish_date=timezone.localdate(),
        )
        Notice.objects.create(
            title="Public Notice",
            content="For everyone",
            category="Circulars",
            target_audience="All",
            publish_date=timezone.localdate(),
        )
        response = client.get("/api/notices/live/")
        assert response.status_code == 200
        titles = [n["title"] for n in response.data]
        assert "Public Notice" in titles
        assert "Internal Staff Notice" not in titles


@pytest.fixture
def make_member_fn(db):
    from apps.members.services import create_member

    counter = {"n": 0}

    def _make(**overrides):
        counter["n"] += 1
        fields = {
            "name": f"Member {counter['n']}",
            "roll_number": f"NOTROLL-{counter['n']:04d}",
            "department": "Science",
            "email": f"noticemember{counter['n']}@example.com",
            "phone": "9876500000",
        }
        fields.update(overrides)
        result = create_member(**fields)
        assert result.ok, result.error
        return result.data["member"]

    return _make

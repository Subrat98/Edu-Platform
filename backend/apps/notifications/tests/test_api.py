import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.circulation.services import issue_book

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    return APIClient()


def login(client, username, password="pass1234"):
    response = client.post("/api/auth/login/", {"identifier": username, "password": password}, format="json")
    assert response.status_code == 200, response.data
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")


def login_as_student(client, member):
    student_user = User.objects.get(member=member)
    student_user.set_password("pass1234")
    student_user.save(update_fields=["password"])
    login(client, student_user.username)


class TestNotificationEndpoints:
    def test_student_sees_own_notifications_only(self, settings_obj, make_member, make_book, client):
        member_a = make_member()
        member_b = make_member()
        book_a = make_book()
        book_b = make_book()
        issue_book(member=member_a, book=book_a)
        issue_book(member=member_b, book=book_b)

        login_as_student(client, member_a)
        response = client.get("/api/notifications/")
        assert response.status_code == 200
        assert response.data["count"] == 1

    def test_unread_count(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        issue_book(member=member, book=book)

        login_as_student(client, member)
        response = client.get("/api/notifications/unread-count/")
        assert response.status_code == 200
        assert response.data["count"] == 1

    def test_mark_read(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book = make_book()
        issue_book(member=member, book=book)

        login_as_student(client, member)
        list_response = client.get("/api/notifications/")
        notification_id = list_response.data["results"][0]["id"]

        mark_response = client.post(f"/api/notifications/{notification_id}/mark-read/")
        assert mark_response.status_code == 200
        assert mark_response.data["isRead"] is True

        unread_response = client.get("/api/notifications/unread-count/")
        assert unread_response.data["count"] == 0

    def test_mark_all_read(self, settings_obj, make_member, make_book, client):
        member = make_member()
        book1 = make_book()
        book2 = make_book()
        issue_book(member=member, book=book1)
        issue_book(member=member, book=book2)

        login_as_student(client, member)
        response = client.post("/api/notifications/mark-all-read/")
        assert response.status_code == 200
        assert response.data["updated"] == 2

    def test_anonymous_cannot_access_notifications(self, client):
        assert client.get("/api/notifications/").status_code == 401

    def test_cannot_mark_another_users_notification_read(self, settings_obj, make_member, make_book, client):
        member_a = make_member()
        member_b = make_member()
        book = make_book()
        issue_book(member=member_a, book=book)

        from ..models import Notification

        notification = Notification.objects.get(recipient_user=member_a.user)

        login_as_student(client, member_b)
        response = client.post(f"/api/notifications/{notification.id}/mark-read/")
        assert response.status_code == 404

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.choices import Role
from apps.members.services import create_member

from ..models import Journal, JournalPublishStatus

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


def upload_journal(client, **overrides):
    payload = {
        "title": "Quarterly Review",
        "author": "J. Editor",
        "classification": "Journals",
        "file": SimpleUploadedFile("review.pdf", b"fake pdf content", content_type="application/pdf"),
    }
    payload.update(overrides)
    return client.post("/api/journals/", payload, format="multipart")


class TestJournalPermissions:
    def test_staff_can_view_but_not_upload(self, client):
        # matrix: staff has books:[view] only.
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/journals/").status_code == 200
        assert upload_journal(client).status_code == 403

    def test_admin_can_upload_journal(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = upload_journal(client)
        assert response.status_code == 201, response.data
        assert response.data["fileSize"] == len(b"fake pdf content")
        assert response.data["publishStatus"] == "Draft"

    def test_upload_invalid_file_format_rejected(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = upload_journal(
            client,
            file=SimpleUploadedFile("script.exe", b"binary content", content_type="application/octet-stream"),
        )
        assert response.status_code == 400
        assert "file" in response.data

    def test_upload_docx_file_succeeds(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = upload_journal(
            client,
            file=SimpleUploadedFile(
                "notes.docx",
                b"fake docx content",
                content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ),
        )
        assert response.status_code == 201

    def test_admin_can_edit_journal_without_replacing_file(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]

        patch_res = client.patch(
            f"/api/journals/{journal_id}/",
            {"title": "Updated Journal Title", "author": "New Author"},
            format="json",
        )
        assert patch_res.status_code == 200
        assert patch_res.data["title"] == "Updated Journal Title"
        assert patch_res.data["author"] == "New Author"

    def test_admin_can_edit_journal_and_replace_file(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]

        new_file = SimpleUploadedFile("updated.pdf", b"new pdf bytes", content_type="application/pdf")
        patch_res = client.patch(
            f"/api/journals/{journal_id}/",
            {"file": new_file, "title": "Replaced File Title"},
            format="multipart",
        )
        assert patch_res.status_code == 200
        assert patch_res.data["title"] == "Replaced File Title"
        assert patch_res.data["fileSize"] == len(b"new pdf bytes")


class TestPublishAndDownload:
    def test_publish_sets_status_and_timestamp(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]

        response = client.post(f"/api/journals/{journal_id}/publish/")
        assert response.status_code == 200
        assert response.data["publishStatus"] == "Published"
        assert response.data["publishedAt"] is not None

    def test_staff_cannot_publish(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]

        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        response = client.post(f"/api/journals/{journal_id}/publish/")
        assert response.status_code == 403

    def test_student_can_download_published_journal_and_count_increments(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]
        client.post(f"/api/journals/{journal_id}/publish/")

        member_result = create_member(
            name="Reader", roll_number="JROLL-0001", department="Science", email="r@example.com", phone="9876500099"
        )
        student_user = User.objects.get(member=member_result.data["member"])
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        # 1st download
        response = client.get(f"/api/journals/{journal_id}/download/")
        assert response.status_code == 200
        journal = Journal.objects.get(id=journal_id)
        assert journal.download_count == 1

        # Same student downloads again: count must NOT increase
        response2 = client.get(f"/api/journals/{journal_id}/download/")
        assert response2.status_code == 200
        journal.refresh_from_db()
        assert journal.download_count == 1

        # Second student downloads: count increments to 2
        member2 = create_member(
            name="ReaderB", roll_number="JROLL-0001B", department="Science", email="rb@example.com", phone="9876500091"
        )
        user2 = User.objects.get(member=member2.data["member"])
        user2.set_password("pass1234")
        user2.save(update_fields=["password"])
        login(client, user2.username)

        response3 = client.get(f"/api/journals/{journal_id}/download/")
        assert response3.status_code == 200
        journal.refresh_from_db()
        assert journal.download_count == 2

    def test_student_cannot_download_unpublished_journal(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]  # not published

        member_result = create_member(
            name="Reader2", roll_number="JROLL-0002", department="Science", email="r2@example.com", phone="9876500098"
        )
        student_user = User.objects.get(member=member_result.data["member"])
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        response = client.get(f"/api/journals/{journal_id}/download/")
        assert response.status_code == 403

    def test_student_can_read_published_journal_and_view_count_increments(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]
        client.post(f"/api/journals/{journal_id}/publish/")

        member_result = create_member(
            name="Reader3", roll_number="JROLL-0003", department="Science", email="r3@example.com", phone="9876500097"
        )
        student_user = User.objects.get(member=member_result.data["member"])
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        # 1st read
        response = client.get(f"/api/journals/{journal_id}/read/")
        assert response.status_code == 200
        assert "inline" in response.headers.get("Content-Disposition", "")
        journal = Journal.objects.get(id=journal_id)
        assert journal.view_count == 1
        assert journal.download_count == 0

        # Same student reads again: count must NOT increase
        response2 = client.get(f"/api/journals/{journal_id}/read/")
        assert response2.status_code == 200
        journal.refresh_from_db()
        assert journal.view_count == 1

        # Second student reads: count increments to 2
        member2 = create_member(
            name="ReaderC", roll_number="JROLL-0003C", department="Science", email="rc@example.com", phone="9876500092"
        )
        user2 = User.objects.get(member=member2.data["member"])
        user2.set_password("pass1234")
        user2.save(update_fields=["password"])
        login(client, user2.username)

        response3 = client.get(f"/api/journals/{journal_id}/read/")
        assert response3.status_code == 200
        journal.refresh_from_db()
        assert journal.view_count == 2

    def test_student_cannot_read_unpublished_journal(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]

        member_result = create_member(
            name="Reader4", roll_number="JROLL-0004", department="Science", email="r4@example.com", phone="9876500096"
        )
        student_user = User.objects.get(member=member_result.data["member"])
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        response = client.get(f"/api/journals/{journal_id}/read/")
        assert response.status_code == 403

    def test_student_can_retrieve_published_journal_detail(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]
        client.post(f"/api/journals/{journal_id}/publish/")

        member_result = create_member(
            name="Reader5", roll_number="JROLL-0005", department="Science", email="r5@example.com", phone="9876500095"
        )
        student_user = User.objects.get(member=member_result.data["member"])
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        response = client.get(f"/api/journals/{journal_id}/")
        assert response.status_code == 200
        assert response.data["id"] == journal_id

    def test_student_cannot_retrieve_unpublished_journal_detail(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        journal_id = upload_journal(client).data["id"]

        member_result = create_member(
            name="Reader6", roll_number="JROLL-0006", department="Science", email="r6@example.com", phone="9876500094"
        )
        student_user = User.objects.get(member=member_result.data["member"])
        student_user.set_password("pass1234")
        student_user.save(update_fields=["password"])
        login(client, student_user.username)

        response = client.get(f"/api/journals/{journal_id}/")
        assert response.status_code == 403


class TestPublishedEndpoint:
    def test_published_only_lists_published_journals(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        upload_journal(client, title="Draft One")
        published_id = upload_journal(client, title="Published One").data["id"]
        client.post(f"/api/journals/{published_id}/publish/")

        response = client.get("/api/journals/published/")
        assert response.status_code == 200
        titles = {j["title"] for j in response.data}
        assert titles == {"Published One"}

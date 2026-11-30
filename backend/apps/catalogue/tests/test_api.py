from decimal import Decimal
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.choices import Role

from ..models import CopyStatus
from ..services import create_book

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


BOOK_PAYLOAD = {
    "accessionNumber": "ACC-100",
    "title": "Intro to Testing",
    "author": "Jane Dev",
    "subject": "Software Engineering",
    "category": "Science",
    "classification": "Science",
    "shelfLocation": "C3",
    "totalCopies": 2,
}


class TestBookPermissions:
    def test_staff_can_view_but_not_create_books(self, client):
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        assert client.get("/api/books/").status_code == 200
        assert client.post("/api/books/", BOOK_PAYLOAD, format="json").status_code == 403

    def test_principal_can_view_but_not_create_books(self, client):
        make_user("principal1", Role.PRINCIPAL)
        login(client, "principal1")
        assert client.get("/api/books/").status_code == 200
        assert client.post("/api/books/", BOOK_PAYLOAD, format="json").status_code == 403

    def test_student_can_view_but_not_create_books(self, client):
        make_user("student1", Role.STUDENT)
        login(client, "student1")
        assert client.get("/api/books/").status_code == 200
        assert client.post("/api/books/", BOOK_PAYLOAD, format="json").status_code == 403

    def test_admin_can_create_and_delete_books(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_response = client.post("/api/books/", BOOK_PAYLOAD, format="json")
        assert create_response.status_code == 201, create_response.data
        assert create_response.data["availableCopies"] == 2

        book_id = create_response.data["id"]
        delete_response = client.delete(f"/api/books/{book_id}/")
        assert delete_response.status_code == 204

    def test_create_book_without_subject_succeeds(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        payload_without_subject = {k: v for k, v in BOOK_PAYLOAD.items() if k != "subject"}
        response = client.post("/api/books/", payload_without_subject, format="json")
        assert response.status_code == 201, response.data
        assert response.data["subject"] is None

    def test_editing_old_book_without_subject_does_not_break(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        result = create_book(
            total_copies=1,
            accession_number="ACC-LEGACY-01",
            title="Legacy Book Without Subject",
            author="Old Author",
            category="Arts",
            classification="Course",
            shelf_location="L1",
            subject=None,
        )
        legacy_book = result.data
        patch_response = client.patch(
            f"/api/books/{legacy_book.id}/",
            {"title": "Updated Legacy Book"},
            format="json",
        )
        assert patch_response.status_code == 200, patch_response.data
        assert patch_response.data["title"] == "Updated Legacy Book"
        assert patch_response.data["subject"] is None

    def test_anonymous_cannot_view_books(self, client):
        assert client.get("/api/books/").status_code == 401

    def test_admin_can_retire_a_book(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_response = client.post("/api/books/", BOOK_PAYLOAD, format="json")
        book_id = create_response.data["id"]

        retire_response = client.patch(f"/api/books/{book_id}/", {"isRetired": True}, format="json")
        assert retire_response.status_code == 200
        assert retire_response.data["status"] == "Retired"

        unretire_response = client.patch(f"/api/books/{book_id}/", {"isRetired": False}, format="json")
        assert unretire_response.status_code == 200
        assert unretire_response.data["status"] == "Available"


class TestBookCopyEndpoints:
    def test_copies_listed_after_create(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_response = client.post("/api/books/", BOOK_PAYLOAD, format="json")
        book_id = create_response.data["id"]

        copies_response = client.get(f"/api/books/{book_id}/copies/")
        assert copies_response.status_code == 200
        assert len(copies_response.data) == 2

    def test_staff_can_update_copy_status(self, client):
        result = create_book(
            total_copies=1,
            accession_number="ACC-200",
            title="Another",
            author="A",
            category="Arts",
            classification="Others",
            shelf_location="D1",
        )
        copy = result.data.copies.first()
        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        # staff only has `circulation`/`reservations` edit, not `books` — books.view only.
        response = client.patch(f"/api/copies/{copy.id}/", {"status": "Damaged"}, format="json")
        assert response.status_code == 403

    def test_admin_can_update_copy_status(self, client):
        result = create_book(
            total_copies=1,
            accession_number="ACC-201",
            title="Another",
            author="A",
            category="Arts",
            classification="Others",
            shelf_location="D1",
        )
        copy = result.data.copies.first()
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.patch(f"/api/copies/{copy.id}/", {"status": "Lost", "reason": "Not returned"}, format="json")
        assert response.status_code == 200
        assert response.data["status"] == "Lost"


class TestCopyListAndBarcodeFilter:
    def test_list_returns_all_copies_for_role_with_books_view(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        client.post("/api/books/", BOOK_PAYLOAD, format="json")

        make_user("staff1", Role.STAFF)
        login(client, "staff1")
        response = client.get("/api/copies/")
        assert response.status_code == 200
        assert response.data["count"] == 2

    def test_filter_by_barcode_finds_the_scanned_copy(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_response = client.post("/api/books/", BOOK_PAYLOAD, format="json")
        book_id = create_response.data["id"]
        copies = client.get(f"/api/books/{book_id}/copies/").data
        target_barcode = copies[0]["barcode"]

        response = client.get(f"/api/copies/?barcode={target_barcode}")
        assert response.status_code == 200
        assert response.data["count"] == 1
        assert response.data["results"][0]["barcode"] == target_barcode

    def test_filter_by_unknown_barcode_returns_empty(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.get("/api/copies/?barcode=NOPE-404")
        assert response.status_code == 200
        assert response.data["count"] == 0


class TestBookExportAndBarcodes:
    def test_export_returns_csv(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        client.post("/api/books/", BOOK_PAYLOAD, format="json")
        response = client.get("/api/books/export/")
        assert response.status_code == 200
        assert response["Content-Type"] == "text/csv"

    def test_barcode_labels_endpoint(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_response = client.post("/api/books/", BOOK_PAYLOAD, format="json")
        book_id = create_response.data["id"]
        response = client.get(f"/api/books/{book_id}/barcode-labels/")
        assert response.status_code == 200
        assert len(response.data) == 2
        assert response.data[0]["accessionNumber"] == "ACC-100"


class TestBookBulkImportAPI:
    def test_bulk_import_requires_file(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        response = client.post("/api/books/bulk-import/")
        assert response.status_code == 400
        assert "file" in response.data["detail"]

    def test_bulk_import_successful_upload(self, client):
        from django.core.files.uploadedfile import SimpleUploadedFile

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")

        csv_data = (
            "accessionNumber,title,author,category,shelfLocation,totalCopies\n"
            "ACC-API-01,Operating System Concepts,Silberschatz,Science,Shelf CS-1,2\n"
        ).encode("utf-8")
        file_obj = SimpleUploadedFile("books.csv", csv_data, content_type="text/csv")

        response = client.post("/api/books/bulk-import/", {"file": file_obj}, format="multipart")
        assert response.status_code == 200
        assert response.data["created"] == 1
        assert response.data["skipped"] == 0


class TestBookSearchAndClassification:
    def test_search_partial_author_surname(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_book(
            accession_number="ACC-SRCH-1",
            title="Database Systems",
            author="Abraham Silberschatz",
            category="Science",
            classification="Science",
            shelf_location="S1",
            total_copies=1,
        )
        res = client.get("/api/books/?search=Silber")
        assert res.status_code == 200
        assert res.data["count"] >= 1
        assert any(b["accessionNumber"] == "ACC-SRCH-1" for b in res.data["results"])

    def test_search_partial_title(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_book(
            accession_number="ACC-SRCH-2",
            title="Advanced Machine Learning",
            author="Kevin Murphy",
            category="Science",
            classification="Science",
            shelf_location="S2",
            total_copies=1,
        )
        res = client.get("/api/books/?search=Machine")
        assert res.status_code == 200
        assert any(b["accessionNumber"] == "ACC-SRCH-2" for b in res.data["results"])

    def test_search_publisher(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_book(
            accession_number="ACC-SRCH-3",
            title="Design Patterns",
            author="Erich Gamma",
            publisher="Addison-Wesley",
            category="Science",
            classification="Science",
            shelf_location="S3",
            total_copies=1,
        )
        res = client.get("/api/books/?search=Wesley")
        assert res.status_code == 200
        assert any(b["accessionNumber"] == "ACC-SRCH-3" for b in res.data["results"])

    def test_search_subject(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_book(
            accession_number="ACC-SRCH-4",
            title="Algorithms in C",
            author="Robert Sedgewick",
            subject="Computer Science",
            category="Science",
            classification="Science",
            shelf_location="S4",
            total_copies=1,
        )
        res = client.get("/api/books/?search=Computer")
        assert res.status_code == 200
        assert any(b["accessionNumber"] == "ACC-SRCH-4" for b in res.data["results"])

    def test_search_numeric_matches_price(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_book(
            accession_number="ACC-SRCH-5",
            title="Unique Price Book",
            author="Price Author",
            price=Decimal("499.50"),
            category="Science",
            classification="Science",
            shelf_location="S5",
            total_copies=1,
        )
        res = client.get("/api/books/?search=499.50")
        assert res.status_code == 200
        assert any(b["accessionNumber"] == "ACC-SRCH-5" for b in res.data["results"])

    @pytest.mark.parametrize(
        "classification_choice",
        [
            "Science",
            "Commerce",
            "Arts",
            "Journals",
            "CurrentAffairs",
            "Others",
        ],
    )
    def test_filter_each_classification(self, client, classification_choice):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        acc = f"ACC-CLS-{classification_choice[:4].strip()}"
        create_book(
            accession_number=acc,
            title=f"Book for {classification_choice}",
            author="Author",
            category="Science",
            classification=classification_choice,
            shelf_location="S1",
            total_copies=1,
        )
        res = client.get(f"/api/books/?classification={classification_choice}")
        assert res.status_code == 200
        assert any(b["accessionNumber"] == acc for b in res.data["results"])
        assert all(b["classification"] == classification_choice for b in res.data["results"])

    def test_filter_plus_search_and_clear_filter(self, client):
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        create_book(
            accession_number="ACC-CLS-MATCH",
            title="Quantum Mechanics Fundamentals",
            author="David Griffiths",
            category="Science",
            classification="Science",
            shelf_location="S1",
            total_copies=1,
        )
        create_book(
            accession_number="ACC-CLS-OTHER",
            title="Quantum Computing Today",
            author="John Preskill",
            category="Commerce",
            classification="Commerce",
            shelf_location="S1",
            total_copies=1,
        )

        # Filter Science + Search Quantum -> only ACC-CLS-MATCH
        res = client.get("/api/books/?classification=Science&search=Quantum")
        assert res.status_code == 200
        accs = [b["accessionNumber"] for b in res.data["results"]]
        assert "ACC-CLS-MATCH" in accs
        assert "ACC-CLS-OTHER" not in accs

        # Clear filter (no classification param) + Search Quantum -> both match
        res_cleared = client.get("/api/books/?search=Quantum")
        assert res_cleared.status_code == 200
        accs_cleared = [b["accessionNumber"] for b in res_cleared.data["results"]]
        assert "ACC-CLS-MATCH" in accs_cleared
        assert "ACC-CLS-OTHER" in accs_cleared

    def test_refetch_after_issue_shows_reduced_available_copies(self, client):
        from apps.catalogue.services import update_copy_status
        make_user("admin1", Role.ADMIN)
        login(client, "admin1")
        res_create = create_book(
            accession_number="ACC-LIVE-COPIES",
            title="Live Copy Tracking Book",
            author="Author",
            category="Science",
            classification="Course",
            shelf_location="S1",
            total_copies=2,
        )
        book = res_create.data

        # Initial fetch -> 2 available
        res1 = client.get(f"/api/books/{book.id}/")
        assert res1.status_code == 200
        assert res1.data["availableCopies"] == 2

        # Issue copy 1
        copy1 = book.copies.first()
        update_copy_status(copy=copy1, status=CopyStatus.ISSUED)

        # Refetch -> reduced to 1 available
        res2 = client.get(f"/api/books/{book.id}/")
        assert res2.status_code == 200
        assert res2.data["availableCopies"] == 1



class TestBookMultipleImages:
    def test_create_and_manage_multiple_book_images(self, client):
        import io
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        def make_image(name, color="red"):
            buf = io.BytesIO()
            img = Image.new("RGB", (20, 20), color=color)
            img.save(buf, format="PNG")
            buf.seek(0)
            return SimpleUploadedFile(name, buf.read(), content_type="image/png")

        make_user("admin1", Role.ADMIN)
        login(client, "admin1")

        front_file = make_image("front.png", "blue")
        back_file = make_image("back.png", "green")
        other1 = make_image("toc.png", "yellow")
        other2 = make_image("index.png", "purple")

        payload = {
            **BOOK_PAYLOAD,
            "accessionNumber": "ACC-IMG-001",
            "title": "Book With Many Images",
            "coverImage": front_file,
            "backCoverImage": back_file,
            "otherImages": [other1, other2],
        }

        # Multi-part post
        response = client.post("/api/books/", payload, format="multipart")
        assert response.status_code == 201, response.data
        book_id = response.data["id"]

        assert response.data["coverImage"] is not None
        assert response.data["backCoverImage"] is not None
        images = response.data["images"]
        assert len(images) == 4

        types = [img["imageType"] for img in images]
        assert "front" in types
        assert "back" in types
        assert types.count("other") == 2

        other_ids = [img["id"] for img in images if img["imageType"] == "other"]

        # Add another image and delete one of the existing other images
        other3 = make_image("sample.png", "orange")
        patch_payload = {
            "title": "Book With Updated Images",
            "otherImages": [other3],
            "deletedImageIds": [other_ids[0]],
        }
        patch_response = client.patch(f"/api/books/{book_id}/", patch_payload, format="multipart")
        assert patch_response.status_code == 200, patch_response.data
        updated_images = patch_response.data["images"]

        # Should still have front, back, and 2 other images (1 deleted, 1 added)
        updated_other_ids = [img["id"] for img in updated_images if img["imageType"] == "other"]
        assert len(updated_other_ids) == 2
        assert other_ids[0] not in updated_other_ids
        assert other_ids[1] in updated_other_ids

        # Test DELETE endpoint on back cover
        del_res = client.delete(f"/api/books/{book_id}/images/back-cover/")
        assert del_res.status_code == 204

        get_res = client.get(f"/api/books/{book_id}/")
        assert get_res.status_code == 200
        assert get_res.data["backCoverImage"] is None
        assert not any(img["imageType"] == "back" for img in get_res.data["images"])

import io
from datetime import timedelta
from unittest.mock import patch

import pytest
from django.core import mail
from django.utils import timezone

from apps.accounts.models import User
from apps.circulation.models import Fine, FineStatus, Loan, LoanStatus
from apps.core.choices import Role
from apps.librarysettings.models import LibrarySettings

from ..models import Member, MemberBlockOverride
from ..services import (
    bulk_import_members,
    clear_block_override,
    create_member,
    delete_member,
    evaluate_block_status,
    override_block,
    update_member,
)

pytestmark = pytest.mark.django_db


def make_member(roll_number="2026100", **overrides):
    fields = {
        "name": "Test Student",
        "roll_number": roll_number,
        "department": "Science",
        "email": "student@example.com",
        "phone": "9876543210",
    }
    fields.update(overrides)
    result = create_member(**fields)
    assert result.ok, result.error
    return result.data["member"]


class TestCreateMember:
    def test_generates_sequential_member_id(self):
        member1 = make_member(roll_number="2026101")
        member2 = make_member(roll_number="2026102")
        assert member1.member_id != member2.member_id
        assert member1.member_id.startswith("MEM-")

    def test_auto_provisions_student_login(self):
        member = make_member(roll_number="2026103")
        user = User.objects.filter(member=member).first()
        assert user is not None
        assert user.role == Role.STUDENT
        assert user.username == "2026103"
        assert user.must_change_password is True

    def test_rejects_duplicate_roll_number(self):
        make_member(roll_number="2026104")
        result = create_member(
            name="Dup", roll_number="2026104", department="Arts", email="dup@example.com", phone="9876543211"
        )
        assert result.ok is False
        assert Member.objects.filter(roll_number="2026104").count() == 1

    def test_sends_digital_library_card_email_with_qr_code(self):
        mail.outbox.clear()
        result = create_member(
            name="Priya Sharma",
            roll_number="2026199",
            department="Physics",
            email="priya@example.com",
            phone="9876543299",
            academic_year="2nd Year",
        )
        assert result.ok is True
        member = result.data["member"]
        temp_pwd = result.data["temporaryPassword"]

        assert len(mail.outbox) == 1
        msg = mail.outbox[0]
        assert msg.to == ["priya@example.com"]
        assert f"Your Digital Library Card - Pathani Samanta College ({member.member_id})" in msg.subject

        # Plain text assertions
        assert "Priya Sharma" in msg.body
        assert "2026199" in msg.body
        assert member.member_id in msg.body
        assert "Physics" in msg.body
        assert temp_pwd in msg.body

        # HTML alternative assertions
        assert len(msg.alternatives) == 1
        html_content, mimetype = msg.alternatives[0]
        assert mimetype == "text/html"
        assert "DIGITAL LIBRARY PASS" in html_content
        assert "Priya Sharma" in html_content
        assert "2026199" in html_content
        assert member.member_id in html_content
        assert "Physics" in html_content
        assert "cid:member_qr" in html_content

        # QR code and downloadable card attachment verification
        assert len(msg.attachments) == 2
        qr_attach = msg.attachments[0]
        assert qr_attach["Content-ID"] == "<member_qr>"
        assert f"qr_{member.member_id}.png" in qr_attach["Content-Disposition"]

        card_attach = msg.attachments[1]
        assert "attachment" in card_attach["Content-Disposition"]
        assert f"Library_Card_{member.member_id}.png" in card_attach["Content-Disposition"]
        assert f"Library_Card_{member.member_id}.png" in html_content

    def test_registration_card_email_uses_library_settings_and_no_password_in_qr(self):
        from apps.librarysettings.models import LibrarySettings
        settings = LibrarySettings.load()
        settings.max_concurrent_loans = 5
        settings.loan_period_days = 21
        settings.save(update_fields=["max_concurrent_loans", "loan_period_days"])

        mail.outbox.clear()
        result = create_member(
            name="Rahul Das",
            roll_number="2026333",
            department="Commerce",
            email="rahul@example.com",
            phone="9876543233",
        )
        assert result.ok is True
        temp_pwd = result.data["temporaryPassword"]

        msg = mail.outbox[0]
        # Verify plain text uses settings
        assert "Up to 5 books concurrently (21 days loan period)" in msg.body
        # Verify HTML uses settings
        html_content, _ = msg.alternatives[0]
        assert "Borrow up to 5 books &bull; 21 days standard loan period" in html_content

        # Verify QR attachment payload does not leak plaintext password
        qr_attach = msg.attachments[0]
        assert temp_pwd.encode("utf-8") not in qr_attach.get_payload(decode=True)

    def test_registration_email_skipped_when_email_blank(self):
        mail.outbox.clear()
        result = create_member(
            name="No Email Student",
            roll_number="2026200",
            department="Chemistry",
            email="",
            phone="9876543200",
        )
        assert result.ok is True
        assert len(mail.outbox) == 0

    def test_registration_survives_smtp_error(self):
        mail.outbox.clear()
        with patch("apps.notifications.emails.EmailMultiAlternatives.send", side_effect=OSError("SMTP error")):
            result = create_member(
                name="Error Student",
                roll_number="2026201",
                department="Mathematics",
                email="err@example.com",
                phone="9876543201",
            )
        assert result.ok is True
        assert Member.objects.filter(roll_number="2026201").exists()


class TestUpdateMember:
    def test_cannot_change_roll_number(self):
        member = make_member(roll_number="2026105")
        result = update_member(member=member, roll_number="9999999")
        assert result.ok is False

    def test_can_update_other_fields(self):
        member = make_member(roll_number="2026106")
        result = update_member(member=member, name="Updated Name", status="Inactive")
        assert result.ok is True
        member.refresh_from_db()
        assert member.name == "Updated Name"
        assert member.status == "Inactive"


class TestBlockOverride:
    def test_override_requires_reason(self):
        member = make_member(roll_number="2026107")
        admin = User.objects.create_user(username="admin1", password="pass1234", name="Admin", role=Role.ADMIN)
        result = override_block(member=member, actor=admin, reason="   ")
        assert result.ok is False

    def test_override_and_clear(self):
        member = make_member(roll_number="2026108")
        admin = User.objects.create_user(username="admin2", password="pass1234", name="Admin", role=Role.ADMIN)
        result = override_block(member=member, actor=admin, reason="Lost card, verified in person.")
        assert result.ok is True
        assert MemberBlockOverride.objects.filter(member=member).exists()

        clear_result = clear_block_override(member=member)
        assert clear_result.ok is True
        assert not MemberBlockOverride.objects.filter(member=member).exists()

    def test_clear_fails_when_no_override_exists(self):
        member = make_member(roll_number="2026109")
        result = clear_block_override(member=member)
        assert result.ok is False


class TestEvaluateBlockStatus:
    def test_not_blocked_by_default(self):
        member = make_member(roll_number="2026110")
        status = evaluate_block_status(member)
        assert status.is_blocked is False
        assert status.reasons == []

    def test_fine_at_threshold_is_not_blocked_and_exceeding_is_blocked(self):
        member = make_member(roll_number="2026111")
        settings = LibrarySettings.load()
        settings.block_fine_threshold = 100
        settings.save(update_fields=["block_fine_threshold"])

        book = _make_book_and_copy("ACC-BLOCK-1")
        loan = Loan.objects.create(
            member=member, book=book["book"], copy=book["copy"], due_date=timezone.localdate(), status=LoanStatus.RETURNED
        )
        fine = Fine.objects.create(loan=loan, overdue_days=5, amount=100, status=FineStatus.PENDING)

        # Fine == 100 at threshold 100 is NOT blocked
        status_at_threshold = evaluate_block_status(member)
        assert status_at_threshold.is_blocked is False
        assert status_at_threshold.reasons == []

        # Fine == 101 at threshold 100 IS blocked
        fine.amount = 101
        fine.save(update_fields=["amount"])
        status_exceeding = evaluate_block_status(member)
        assert status_exceeding.is_blocked is True
        assert "exceeds" in status_exceeding.primary_reason
        assert "101" in status_exceeding.primary_reason
        assert "100" in status_exceeding.primary_reason

    def test_overdue_at_limit_is_not_blocked_and_beyond_limit_is_blocked(self):
        member = make_member(roll_number="2026112")
        settings = LibrarySettings.load()
        settings.block_overdue_days = 7
        settings.save(update_fields=["block_overdue_days"])

        book = _make_book_and_copy("ACC-BLOCK-2")
        loan = Loan.objects.create(
            member=member,
            book=book["book"],
            copy=book["copy"],
            due_date=timezone.localdate() - timedelta(days=7),
            status=LoanStatus.ACTIVE,
        )

        # Overdue exactly 7 days at limit 7 is NOT blocked
        status_at_limit = evaluate_block_status(member)
        assert status_at_limit.is_blocked is False
        assert status_at_limit.reasons == []

        # Overdue 8 days at limit 7 IS blocked
        loan.due_date = timezone.localdate() - timedelta(days=8)
        loan.save(update_fields=["due_date"])
        status_beyond = evaluate_block_status(member)
        assert status_beyond.is_blocked is True
        assert "exceeds" in status_beyond.primary_reason
        assert "8" in status_beyond.primary_reason
        assert "7" in status_beyond.primary_reason

    def test_is_overridden_reflects_active_override(self):
        member = make_member(roll_number="2026113")
        settings = LibrarySettings.load()
        settings.block_fine_threshold = 100
        settings.save(update_fields=["block_fine_threshold"])

        book = _make_book_and_copy("ACC-BLOCK-3")
        loan = Loan.objects.create(
            member=member, book=book["book"], copy=book["copy"], due_date=timezone.localdate(), status=LoanStatus.RETURNED
        )
        Fine.objects.create(loan=loan, overdue_days=6, amount=101, status=FineStatus.PENDING)

        admin = User.objects.create_user(username="admin3", password="pass1234", name="Admin", role=Role.ADMIN)
        override_block(member=member, actor=admin, reason="Manual override for testing.")
        status = evaluate_block_status(member)
        assert status.is_blocked is True
        assert status.is_overridden is True


def _make_book_and_copy(accession_number):
    from apps.catalogue.services import create_book

    result = create_book(
        total_copies=1,
        accession_number=accession_number,
        title="Block Test Book",
        author="A",
        category="Science",
        classification="Course",
        shelf_location="Z1",
    )
    book = result.data
    return {"book": book, "copy": book.copies.first()}


class TestBulkImportMembers:
    def test_imports_valid_rows_and_skips_bad_ones(self):
        csv_content = (
            "name,rollNumber,department,email,phone,academicYear\n"
            "Good Student,2026200,Science,good@example.com,9876500001,2025-26\n"
            "Missing Phone,2026201,Science,missing@example.com,,2025-26\n"
            "Bad Department,2026202,Astrology,bad@example.com,9876500002,2025-26\n"
        )
        result = bulk_import_members(csv_file=io.BytesIO(csv_content.encode("utf-8")))
        assert result["created"] == 1
        assert result["skipped"] == 2
        assert len(result["errors"]) == 2
        assert Member.objects.filter(roll_number="2026200").exists()

    def test_skips_duplicate_roll_numbers_within_existing_data(self):
        make_member(roll_number="2026210")
        csv_content = "name,rollNumber,department,email,phone\nDup,2026210,Science,dup@example.com,9876500003\n"
        result = bulk_import_members(csv_file=io.BytesIO(csv_content.encode("utf-8")))
        assert result["created"] == 0
        assert result["skipped"] == 1


class TestDeleteMember:
    def test_delete_member_succeeds_and_removes_user(self):
        member = make_member(roll_number="2026501")
        assert User.objects.filter(username="2026501").exists()

        result = delete_member(member=member)
        assert result.ok is True
        assert not Member.objects.filter(roll_number="2026501").exists()
        assert not User.objects.filter(username="2026501").exists()

    def test_delete_member_blocked_if_active_loan_exists(self):
        from apps.catalogue.services import create_book
        from apps.circulation.services import issue_book

        member = make_member(roll_number="2026502")
        book_res = create_book(
            accession_number="ACC-DEL-01",
            title="Delete Test Book",
            author="Author",
            category="Science",
            total_copies=1,
        )
        book = book_res.data
        issue_res = issue_book(member=member, book=book)
        assert issue_res.ok is True

        result = delete_member(member=member)
        assert result.ok is False
        assert "active loans" in result.error
        assert Member.objects.filter(roll_number="2026502").exists()

"""
Service layer for member business rules, including evaluate_block_status
ported 1:1 from src/utils/blockChecker.ts.
"""
import csv
import io
from dataclasses import dataclass, field
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.core.choices import Role
from apps.core.results import ServiceResult

from .models import Member, MemberBlockOverride, MemberDepartment, MemberStatus


def _generate_member_id() -> str:
    last = Member.objects.order_by("-member_id").first()
    if last and last.member_id.startswith("MEM-") and last.member_id[4:].isdigit():
        next_number = int(last.member_id[4:]) + 1
    else:
        next_number = Member.objects.count() + 1001
    return f"MEM-{next_number}"


@transaction.atomic
def create_member(
    *,
    name,
    roll_number,
    department,
    email,
    phone="",
    academic_year=None,
    status=None,
    password=None,
    role=Role.STUDENT,
) -> ServiceResult:
    if Member.objects.filter(roll_number=roll_number).exists():
        return ServiceResult.failure("A member with this roll number already exists.")

    member = Member.objects.create(
        member_id=_generate_member_id(),
        name=name,
        role=role or Role.STUDENT,
        roll_number=roll_number,
        department=department,
        academic_year=academic_year,
        email=email,
        phone=phone or "",
        status=status or MemberStatus.ACTIVE,
    )

    from apps.accounts.services import ensure_user_for_member
    from apps.notifications.emails import send_member_registration_card_email

    _user, assigned_password = ensure_user_for_member(member, initial_password=password, role=role)

    send_member_registration_card_email(member, temporary_password=assigned_password)

    return ServiceResult.success({"member": member, "temporaryPassword": assigned_password})


@transaction.atomic
def update_member(*, member: Member, **changes) -> ServiceResult:
    if "roll_number" in changes and changes["roll_number"] != member.roll_number:
        return ServiceResult.failure("Roll number cannot be changed after the member is created.")
    changes.pop("roll_number", None)
    new_password = changes.pop("password", None)
    for field_name, value in changes.items():
        setattr(member, field_name, value)
    member.save()

    from apps.accounts.services import ensure_user_for_member

    if new_password and str(new_password).strip():
        ensure_user_for_member(member, initial_password=str(new_password).strip(), role=member.role)
    elif hasattr(member, "user") and member.user:
        member.user.name = member.name
        member.user.role = member.role
        if member.email:
            member.user.email = member.email
        if member.phone:
            member.user.phone = member.phone
        member.user.save(update_fields=["name", "role", "email", "phone"])

    return ServiceResult.success(member)


@transaction.atomic
def delete_member(*, member: Member) -> ServiceResult:
    """Deletes a member and their linked user account.
    Fails if the member has active loans. If all loans are returned (or none),
    removes historical loan records, requests, and reservations, then deletes
    the linked user and member.
    """
    from apps.circulation.models import Loan, LoanStatus

    active_loans = Loan.objects.filter(member=member, status=LoanStatus.ACTIVE)
    if active_loans.exists():
        return ServiceResult.failure(
            "Cannot delete member while they have active loans. Please return or resolve their borrowed books first."
        )

    Loan.objects.filter(member=member).delete()

    if hasattr(member, "user") and member.user:
        member.user.delete()

    member.delete()
    return ServiceResult.success(None)


def override_block(*, member: Member, actor, reason: str) -> ServiceResult:
    if not reason or not reason.strip():
        return ServiceResult.failure("A reason is required to override a block.")

    override, _created = MemberBlockOverride.objects.update_or_create(
        member=member,
        defaults={
            "overridden_by": actor,
            "overridden_by_name": getattr(actor, "name", str(actor)),
            "reason": reason.strip(),
            "overridden_at": timezone.now(),
        },
    )
    return ServiceResult.success(override)


def clear_block_override(*, member: Member) -> ServiceResult:
    deleted_count, _ = MemberBlockOverride.objects.filter(member=member).delete()
    if not deleted_count:
        return ServiceResult.failure("This member does not have an active block override.")
    return ServiceResult.success(None)


def remove_block_override(*, member: Member) -> ServiceResult:
    return clear_block_override(member=member)


@dataclass
class BlockStatus:
    is_blocked: bool
    reasons: list = field(default_factory=list)
    is_overridden: bool = False
    primary_reason: str | None = None


def evaluate_block_status(member: Member) -> BlockStatus:
    """Ported from src/utils/blockChecker.ts: a member is auto-blocked if
    unpaid fines exceed blockFineThreshold, or an active loan is overdue
    beyond blockOverdueDays. Membership status (Active/Inactive/
    Suspended) is a separate, earlier check in the issue flow — not part of
    this block evaluation."""
    from apps.circulation.models import Fine, FineStatus, Loan, LoanStatus
    from apps.librarysettings.models import LibrarySettings

    settings = LibrarySettings.load()
    reasons = []

    unpaid_total = (
        Fine.objects.filter(loan__member=member, status=FineStatus.PENDING).aggregate(total=Sum("amount"))[
            "total"
        ]
        or Decimal("0")
    )
    if unpaid_total > settings.block_fine_threshold:
        reasons.append(
            f"Unpaid fines total of Rs. {unpaid_total} exceeds the block threshold "
            f"(Rs. {settings.block_fine_threshold})."
        )

    today = timezone.localdate()
    max_overdue_days = 0
    for loan in Loan.objects.filter(member=member, status=LoanStatus.ACTIVE):
        days = (today - loan.due_date).days
        if days > max_overdue_days:
            max_overdue_days = days
    if max_overdue_days > settings.block_overdue_days:
        reasons.append(
            f"A loan is {max_overdue_days} day(s) overdue, which exceeds the block "
            f"threshold ({settings.block_overdue_days} days)."
        )

    is_overridden = MemberBlockOverride.objects.filter(member=member).exists()
    return BlockStatus(
        is_blocked=bool(reasons),
        reasons=reasons,
        is_overridden=is_overridden,
        primary_reason=reasons[0] if reasons else None,
    )


_VALID_DEPARTMENTS = {choice.lower(): choice for choice in MemberDepartment.values}
_REQUIRED_CSV_FIELDS = ("name", "rollNumber", "department", "email", "phone")


_MEMBER_KEY_MAPPING = {
    "name": "name",
    "studentname": "name",
    "rollnumber": "rollNumber",
    "rollno": "rollNumber",
    "roll": "rollNumber",
    "empid": "rollNumber",
    "employeeid": "rollNumber",
    "staffid": "rollNumber",
    "username": "rollNumber",
    "role": "role",
    "department": "department",
    "dept": "department",
    "email": "email",
    "phone": "phone",
    "phonenumber": "phone",
    "mobile": "phone",
    "academicyear": "academicYear",
    "academic_year": "academicYear",
}


def bulk_import_members(*, csv_file) -> dict:
    """Parses an Excel (.xlsx) or CSV file with columns name,rollNumber,department,email,phone,
    academicYear(optional),role(optional). Returns {created, skipped, errors: [{row, reason}]}
    — a malformed row is skipped, not fatal to the whole import."""
    filename = getattr(csv_file, "name", "").lower()
    raw = csv_file.read()
    if isinstance(raw, str):
        raw = raw.encode("utf-8")

    rows = []
    if filename.endswith(".xlsx") or filename.endswith(".xls") or raw.startswith(b"PK\x03\x04"):
        try:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
            sheet = wb.active
            rows_iter = list(sheet.iter_rows(values_only=True))
            if rows_iter:
                header = [str(col).strip() if col is not None else "" for col in rows_iter[0]]
                for row_idx, row in enumerate(rows_iter[1:], start=2):
                    if not any(v is not None and str(v).strip() != "" for v in row):
                        continue
                    row_dict = {}
                    for col_idx, col_name in enumerate(header):
                        if col_name and col_idx < len(row):
                            row_dict[col_name] = str(row[col_idx] or "").strip()
                    row_dict["_row_number"] = row_idx
                    rows.append(row_dict)
        except Exception:
            pass

    if not rows:
        text = raw.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        for row_idx, row in enumerate(reader, start=2):
            if not any(v and str(v).strip() != "" for v in row.values()):
                continue
            row_dict = {str(k).strip(): (str(v) if v is not None else "").strip() for k, v in row.items() if k is not None}
            row_dict["_row_number"] = row_idx
            rows.append(row_dict)

    created = 0
    skipped = 0
    errors = []

    for row in rows:
        index = row.get("_row_number", 0)
        try:
            norm_row = {}
            for k, v in row.items():
                if k == "_row_number":
                    continue
                clean_k = "".join(c for c in k.lower() if c.isalnum())
                mapped_k = _MEMBER_KEY_MAPPING.get(clean_k, clean_k)
                norm_row[mapped_k] = v

            values = {key: (norm_row.get(key) or "").strip() for key in _REQUIRED_CSV_FIELDS}
            missing = [key for key, value in values.items() if not value]
            if missing:
                errors.append({"row": index, "reason": f"Missing required field(s): {', '.join(missing)}."})
                skipped += 1
                continue

            department = _VALID_DEPARTMENTS.get(values["department"].lower())
            if not department:
                errors.append(
                    {"row": index, "reason": f"Unknown department '{values['department']}'."}
                )
                skipped += 1
                continue

            role_val = (norm_row.get("role") or "").strip().lower()
            role = role_val if role_val in Role.values else Role.STUDENT

            result = create_member(
                name=values["name"],
                role=role,
                roll_number=values["rollNumber"],
                department=department,
                email=values["email"],
                phone=values["phone"],
                academic_year=(norm_row.get("academicYear") or "").strip() or None,
            )
            if not result.ok:
                errors.append({"row": index, "reason": result.error})
                skipped += 1
                continue
            created += 1
        except Exception as exc:  # a single bad row must not abort the import
            errors.append({"row": index, "reason": str(exc)})
            skipped += 1

    return {"created": created, "skipped": skipped, "errors": errors}

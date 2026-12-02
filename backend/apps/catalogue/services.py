"""
Service layer for catalogue business rules. Book.total_copies is treated as
an "intended stock count": creating a book with totalCopies=N auto-generates
N BookCopy rows, and editing it reconciles by adding or withdrawing copies
rather than being a raw field write (see the backend plan's Book model note).
"""
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.core.results import ServiceResult

from .models import Book, BookCopy, CopyStatus


def generate_barcode(accession_number: str, copy_number: int) -> str:
    return f"{accession_number}-C{copy_number:02d}"


@transaction.atomic
def create_book(*, total_copies: int = 1, **book_fields) -> ServiceResult:
    accession_number = book_fields.get("accession_number")
    if Book.objects.filter(accession_number=accession_number).exists():
        return ServiceResult.failure("A book with this accession number already exists.")

    book = Book.objects.create(total_copies=total_copies, **book_fields)
    copies = [
        BookCopy(
            barcode=generate_barcode(accession_number, n),
            book=book,
            copy_number=n,
            shelf_location=book.shelf_location,
        )
        for n in range(1, total_copies + 1)
    ]
    BookCopy.objects.bulk_create(copies)
    return ServiceResult.success(book)


@transaction.atomic
def update_book(*, book: Book, **changes) -> ServiceResult:
    if "accession_number" in changes and changes["accession_number"] != book.accession_number:
        return ServiceResult.failure("Accession number cannot be changed after the book is created.")
    changes.pop("accession_number", None)

    new_total_copies = changes.pop("total_copies", None)
    for field, value in changes.items():
        setattr(book, field, value)
    book.save()

    if new_total_copies is not None:
        _reconcile_copy_count(book, new_total_copies)

    return ServiceResult.success(book)


def _reconcile_copy_count(book: Book, new_total_copies: int) -> None:
    current_count = book.copies.exclude(status=CopyStatus.WITHDRAWN).count()
    if new_total_copies > current_count:
        needed = new_total_copies - current_count
        max_number = book.copies.aggregate(m=Max("copy_number"))["m"] or 0
        new_copies = [
            BookCopy(
                barcode=generate_barcode(book.accession_number, n),
                book=book,
                copy_number=n,
                shelf_location=book.shelf_location,
            )
            for n in range(max_number + 1, max_number + needed + 1)
        ]
        BookCopy.objects.bulk_create(new_copies)
    elif new_total_copies < current_count:
        # Withdraw the highest-numbered Available copies to reach the target;
        # copies currently Issued/Held/etc. are never force-removed, so the
        # actual count may stay above new_total_copies if too few are free.
        excess = current_count - new_total_copies
        withdrawable_ids = list(
            book.copies.filter(status=CopyStatus.AVAILABLE)
            .order_by("-copy_number")
            .values_list("id", flat=True)[:excess]
        )
        BookCopy.objects.filter(id__in=withdrawable_ids).update(
            status=CopyStatus.WITHDRAWN,
            status_changed_date=timezone.now(),
            status_reason="Withdrawn: total copies reduced by an administrator.",
        )
    book.total_copies = book.copies.exclude(status=CopyStatus.WITHDRAWN).count()
    book.save(update_fields=["total_copies"])


def add_copy(*, book: Book) -> BookCopy:
    max_number = book.copies.aggregate(m=Max("copy_number"))["m"] or 0
    next_number = max_number + 1
    copy = BookCopy.objects.create(
        barcode=generate_barcode(book.accession_number, next_number),
        book=book,
        copy_number=next_number,
        shelf_location=book.shelf_location,
    )
    book.total_copies = book.copies.exclude(status=CopyStatus.WITHDRAWN).count()
    book.save(update_fields=["total_copies"])
    return copy


def update_copy_status(*, copy: BookCopy, status: str, reason: str | None = None) -> ServiceResult:
    if status not in CopyStatus.values:
        return ServiceResult.failure("Invalid copy status.")
    old_status = copy.status
    copy.status = status
    copy.status_reason = reason
    copy.status_changed_date = timezone.now()
    copy.save(update_fields=["status", "status_reason", "status_changed_date"])
    if old_status == CopyStatus.WITHDRAWN or status == CopyStatus.WITHDRAWN:
        book = copy.book
        book.total_copies = book.copies.exclude(status=CopyStatus.WITHDRAWN).count()
        book.save(update_fields=["total_copies"])
    return ServiceResult.success(copy)


# ============================================================================
# Bulk Import Books Service
# ============================================================================

import csv
import datetime
import io
from decimal import Decimal, InvalidOperation
from .models import BookCategory, BookClassification, BookDepartment

_CATEGORY_LOOKUP = {c.lower(): c for c in BookCategory.values}
_CATEGORY_LOOKUP.update({
    "journals": BookCategory.JOURNALS,
    "journal": BookCategory.JOURNALS,
    "magazines": BookCategory.JOURNALS,
    "magazine": BookCategory.JOURNALS,
    "journals & magazines": BookCategory.JOURNALS,
    "journals and magazines": BookCategory.JOURNALS,
})

_CLASSIFICATION_LOOKUP = {c.lower(): c for c in BookClassification.values}
_CLASSIFICATION_LOOKUP.update({
    "science": BookClassification.SCIENCE,
    "commerce": BookClassification.COMMERCE,
    "arts": BookClassification.ARTS,
    "journals": BookClassification.JOURNALS,
    "journal": BookClassification.JOURNALS,
    "currentaffairs": BookClassification.CURRENT_AFFAIRS,
    "current affairs": BookClassification.CURRENT_AFFAIRS,
    "current-affairs": BookClassification.CURRENT_AFFAIRS,
    "others": BookClassification.OTHERS,
    "other": BookClassification.OTHERS,
    # Legacy mappings
    "stream arts": BookClassification.ARTS,
    "stream - arts": BookClassification.ARTS,
    "stream science": BookClassification.SCIENCE,
    "stream - science": BookClassification.SCIENCE,
    "course": BookClassification.OTHERS,
})

_DEPARTMENT_LOOKUP = {d.lower(): d for d in BookDepartment.values}
_DEPARTMENT_LOOKUP.update({
    "cs": BookDepartment.COMPUTER_SCIENCE,
    "comp sci": BookDepartment.COMPUTER_SCIENCE,
    "computer": BookDepartment.COMPUTER_SCIENCE,
    "math": BookDepartment.MATHEMATICS,
    "maths": BookDepartment.MATHEMATICS,
    "pol sci": BookDepartment.POLITICAL_SCIENCE,
    "pol science": BookDepartment.POLITICAL_SCIENCE,
})

_KEY_MAPPING = {
    "accessionnumber": "accession_number",
    "accessionno": "accession_number",
    "accession_no": "accession_number",
    "accession": "accession_number",
    "accno": "accession_number",
    "title": "title",
    "booktitle": "title",
    "author": "author",
    "authorname": "author",
    "category": "category",
    "bookcategory": "category",
    "classification": "classification",
    "department": "department",
    "dept": "department",
    "shelflocation": "shelf_location",
    "shelf_location": "shelf_location",
    "shelf": "shelf_location",
    "shelfno": "shelf_location",
    "totalcopies": "total_copies",
    "total_copies": "total_copies",
    "copies": "total_copies",
    "copycount": "total_copies",
    "dateofpurchase": "date_of_purchase",
    "date_of_purchase": "date_of_purchase",
    "purchasedate": "date_of_purchase",
    "acquisitiondate": "acquisition_date",
    "acquisition_date": "acquisition_date",
    "acquisitionsource": "acquisition_source",
    "acquisition_source": "acquisition_source",
    "price": "price",
    "isbn": "isbn",
    "isbnnumber": "isbn",
    "publisher": "publisher",
    "edition": "edition",
    "subject": "subject",
    "libraryuseonly": "library_use_only",
    "library_use_only": "library_use_only",
}


def _read_rows_from_file(file_obj) -> list[dict]:
    filename = getattr(file_obj, "name", "").lower()
    raw = file_obj.read()
    if isinstance(raw, str):
        raw = raw.encode("utf-8")

    # If it is an Excel workbook (.xlsx, .xls or zip PK header)
    if filename.endswith(".xlsx") or filename.endswith(".xls") or raw.startswith(b"PK\x03\x04"):
        try:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
            sheet = wb.active
            rows_iter = list(sheet.iter_rows(values_only=True))
            if not rows_iter:
                return []
            header = [str(col).strip() if col is not None else "" for col in rows_iter[0]]
            data_rows = []
            for row_idx, row in enumerate(rows_iter[1:], start=2):
                if not any(v is not None and str(v).strip() != "" for v in row):
                    continue
                row_dict = {}
                for col_idx, col_name in enumerate(header):
                    if col_name and col_idx < len(row):
                        row_dict[col_name] = row[col_idx]
                row_dict["_row_number"] = row_idx
                data_rows.append(row_dict)
            return data_rows
        except Exception:
            pass

    # Standard CSV
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    data_rows = []
    for row_idx, row in enumerate(reader, start=2):
        if not any(v and str(v).strip() != "" for v in row.values()):
            continue
        row_dict = {str(k).strip(): v for k, v in row.items() if k is not None}
        row_dict["_row_number"] = row_idx
        data_rows.append(row_dict)
    return data_rows


def _parse_date_str(val) -> str | None:
    if val is None or str(val).strip() == "":
        return None
    if isinstance(val, (datetime.date, datetime.datetime)):
        return val.strftime("%Y-%m-%d") if isinstance(val, datetime.date) else val.date().strftime("%Y-%m-%d")
    s = str(val).strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y", "%Y/%m/%d"):
        try:
            return datetime.datetime.strptime(s, fmt).date().strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def _parse_bool_val(val) -> bool:
    if val is None:
        return False
    if isinstance(val, bool):
        return val
    s = str(val).strip().lower()
    return s in ("true", "1", "yes", "y", "t")


def _parse_price_val(val) -> Decimal | None:
    if val is None or str(val).strip() == "":
        return None
    try:
        cleaned = str(val).replace("$", "").replace("₹", "").replace(",", "").strip()
        d = Decimal(cleaned)
        return d if d >= 0 else None
    except (InvalidOperation, ValueError):
        return None


def bulk_import_books(*, file_obj) -> dict:
    """Parses an Excel (.xlsx/.xls) or CSV file containing book records.
    Returns {created, skipped, errors: [{row, reason}]}.
    """
    rows = _read_rows_from_file(file_obj)
    created = 0
    skipped = 0
    errors = []
    seen_accessions = set()

    for row in rows:
        row_num = row.get("_row_number", 0)

        # Normalize keys by removing spaces, underscores, and lowercase
        norm_row = {}
        for k, v in row.items():
            if k == "_row_number":
                continue
            cleaned_k = "".join(c for c in k.lower() if c.isalnum())
            mapped_k = _KEY_MAPPING.get(cleaned_k, cleaned_k)
            norm_row[mapped_k] = v

        accession_number = str(norm_row.get("accession_number") or "").strip()
        title = str(norm_row.get("title") or "").strip()
        author = str(norm_row.get("author") or "").strip()
        category_raw = str(norm_row.get("category") or "").strip()
        shelf_location = str(norm_row.get("shelf_location") or "").strip()

        # Validations for required fields
        if not accession_number:
            errors.append({"row": row_num, "reason": "Missing required field: Accession Number."})
            skipped += 1
            continue

        if not title:
            errors.append({"row": row_num, "reason": "Missing required field: Title."})
            skipped += 1
            continue

        if not author:
            errors.append({"row": row_num, "reason": "Missing required field: Author."})
            skipped += 1
            continue

        if not shelf_location:
            errors.append({"row": row_num, "reason": "Missing required field: Shelf Location."})
            skipped += 1
            continue

        if not category_raw:
            errors.append({"row": row_num, "reason": "Missing required field: Category."})
            skipped += 1
            continue

        category = _CATEGORY_LOOKUP.get(category_raw.lower())
        if not category:
            errors.append({
                "row": row_num,
                "reason": f"Invalid category '{category_raw}'. Valid options: Arts, Science, Commerce, Journals and Magazines.",
            })
            skipped += 1
            continue

        # Check duplicate accession number in batch or in database
        acc_key = accession_number.upper()
        if acc_key in seen_accessions or Book.objects.filter(accession_number=accession_number).exists():
            errors.append({
                "row": row_num,
                "reason": f"A book with accession number '{accession_number}' already exists.",
            })
            skipped += 1
            continue

        # Classification validation / default
        class_raw = str(norm_row.get("classification") or "").strip()
        classification = BookClassification.OTHERS
        if class_raw:
            classification = _CLASSIFICATION_LOOKUP.get(class_raw.lower())
            if not classification:
                errors.append({"row": row_num, "reason": f"Unknown classification '{class_raw}'."})
                skipped += 1
                continue

        # Department validation (optional)
        dept_raw = str(norm_row.get("department") or "").strip()
        department = None
        if dept_raw:
            department = _DEPARTMENT_LOOKUP.get(dept_raw.lower())
            if not department:
                errors.append({"row": row_num, "reason": f"Unknown department '{dept_raw}'."})
                skipped += 1
                continue

        # Parse total copies
        total_copies_val = norm_row.get("total_copies")
        total_copies = 1
        if total_copies_val is not None and str(total_copies_val).strip() != "":
            try:
                total_copies = max(1, int(float(str(total_copies_val).strip())))
            except (ValueError, TypeError):
                total_copies = 1

        date_of_purchase = _parse_date_str(norm_row.get("date_of_purchase"))
        acquisition_date = _parse_date_str(norm_row.get("acquisition_date")) or date_of_purchase
        price = _parse_price_val(norm_row.get("price"))
        isbn = str(norm_row.get("isbn") or "").strip() or None
        publisher = str(norm_row.get("publisher") or "").strip() or None
        edition = str(norm_row.get("edition") or "").strip() or None
        subject = str(norm_row.get("subject") or "").strip() or None
        library_use_only = _parse_bool_val(norm_row.get("library_use_only"))

        try:
            result = create_book(
                accession_number=accession_number,
                title=title,
                author=author,
                category=category,
                classification=classification,
                department=department,
                shelf_location=shelf_location,
                total_copies=total_copies,
                date_of_purchase=date_of_purchase,
                acquisition_date=acquisition_date,
                price=price,
                isbn=isbn,
                publisher=publisher,
                edition=edition,
                subject=subject,
                library_use_only=library_use_only,
            )
            if not result.ok:
                errors.append({"row": row_num, "reason": result.error})
                skipped += 1
                continue

            seen_accessions.add(acc_key)
            created += 1
        except Exception as exc:
            errors.append({"row": row_num, "reason": str(exc)})
            skipped += 1

    return {"created": created, "skipped": skipped, "errors": errors}

import pytest

from ..models import Book, BookCopy, CopyStatus
from ..services import add_copy, create_book, update_book, update_copy_status

pytestmark = pytest.mark.django_db


def make_book(accession_number="ACC-001", total_copies=3, **overrides):
    fields = {
        "accession_number": accession_number,
        "title": "Test Book",
        "author": "Some Author",
        "category": "Science",
        "classification": "Course",
        "shelf_location": "A1",
    }
    fields.update(overrides)
    result = create_book(total_copies=total_copies, **fields)
    assert result.ok, result.error
    return result.data


class TestCreateBook:
    def test_auto_generates_copies(self):
        book = make_book(total_copies=3)
        assert book.copies.count() == 3
        assert book.available_copies == 3
        assert book.status == "Available"

    def test_rejects_duplicate_accession_number(self):
        make_book(accession_number="DUP-1")
        result = create_book(
            total_copies=1,
            accession_number="DUP-1",
            title="Another",
            author="Someone",
            category="Arts",
            classification="Others",
            shelf_location="B1",
        )
        assert result.ok is False
        assert Book.objects.filter(accession_number="DUP-1").count() == 1

    def test_barcodes_are_unique_per_copy(self):
        book = make_book(total_copies=2)
        barcodes = set(book.copies.values_list("barcode", flat=True))
        assert len(barcodes) == 2


class TestUpdateBook:
    def test_cannot_change_accession_number(self):
        book = make_book()
        result = update_book(book=book, accession_number="NEW-ACC")
        assert result.ok is False

    def test_increasing_total_copies_adds_copies(self):
        book = make_book(total_copies=2)
        result = update_book(book=book, total_copies=5)
        assert result.ok is True
        assert book.copies.count() == 5

    def test_decreasing_total_copies_withdraws_available_copies(self):
        book = make_book(total_copies=5)
        result = update_book(book=book, total_copies=2)
        assert result.ok is True
        assert book.copies.filter(status=CopyStatus.AVAILABLE).count() == 2
        assert book.copies.filter(status=CopyStatus.WITHDRAWN).count() == 3

    def test_decreasing_total_copies_never_force_removes_issued_copies(self):
        book = make_book(total_copies=3)
        issued_copy = book.copies.first()
        issued_copy.status = CopyStatus.ISSUED
        issued_copy.save(update_fields=["status"])

        result = update_book(book=book, total_copies=1)
        assert result.ok is True
        # Only 2 Available copies existed to withdraw; the Issued one survives.
        assert book.copies.filter(status=CopyStatus.ISSUED).count() == 1
        assert book.copies.count() == 3

    def test_lower_then_raise_total_copies_creates_new_copy_and_keeps_withdrawn(self):
        # 3 copies, lower to 2, raise to 3 gives a new copy 4 and copy 3 stays Withdrawn
        book = make_book(total_copies=3)
        assert book.copies.count() == 3
        assert book.total_copies == 3

        # Lower total to 2: copy 3 becomes Withdrawn
        res_lower = update_book(book=book, total_copies=2)
        assert res_lower.ok is True
        book.refresh_from_db()
        assert book.total_copies == 2
        assert book.copies.filter(status=CopyStatus.WITHDRAWN).count() == 1
        copy3 = book.copies.get(copy_number=3)
        assert copy3.status == CopyStatus.WITHDRAWN

        # Raise total back to 3: gives new copy 4, copy 3 stays Withdrawn
        res_raise = update_book(book=book, total_copies=3)
        assert res_raise.ok is True
        book.refresh_from_db()
        assert book.total_copies == 3
        assert book.copies.count() == 4
        assert book.copies.filter(status=CopyStatus.WITHDRAWN).count() == 1
        copy3.refresh_from_db()
        assert copy3.status == CopyStatus.WITHDRAWN
        copy4 = book.copies.get(copy_number=4)
        assert copy4.status == CopyStatus.AVAILABLE
        assert copy4.barcode == f"{book.accession_number}-C04"

    def test_add_copy_after_withdrawal_gets_fresh_number(self):
        book = make_book(total_copies=3)
        update_book(book=book, total_copies=2)
        book.refresh_from_db()
        assert book.copies.get(copy_number=3).status == CopyStatus.WITHDRAWN

        copy4 = add_copy(book=book)
        assert copy4.copy_number == 4
        assert copy4.barcode == f"{book.accession_number}-C04"
        book.refresh_from_db()
        assert book.total_copies == 3
        assert book.copies.get(copy_number=3).status == CopyStatus.WITHDRAWN

    def test_barcodes_stay_unique_across_withdrawals_and_additions(self):
        book = make_book(total_copies=3)
        update_book(book=book, total_copies=2)
        update_book(book=book, total_copies=3)
        add_copy(book=book)
        barcodes = list(book.copies.values_list("barcode", flat=True))
        assert len(barcodes) == len(set(barcodes)) == 5
        copy_numbers = list(book.copies.values_list("copy_number", flat=True))
        assert sorted(copy_numbers) == [1, 2, 3, 4, 5]

    def test_library_use_only_book_is_never_issuable_is_a_catalogue_fact_not_enforced_here(self):
        # library_use_only enforcement belongs to circulation.issue_book (Phase 3);
        # this test just confirms the flag round-trips correctly on update.
        book = make_book()
        result = update_book(book=book, library_use_only=True)
        assert result.ok is True
        book.refresh_from_db()
        assert book.library_use_only is True


class TestCopyStatus:
    def test_available_copies_excludes_non_available_statuses(self):
        book = make_book(total_copies=3)
        copy = book.copies.first()
        result = update_copy_status(copy=copy, status=CopyStatus.DAMAGED, reason="Water damage")
        assert result.ok is True
        assert book.available_copies == 2
        assert book.status == "Available"

    def test_book_becomes_fully_issued_when_no_copies_available(self):
        book = make_book(total_copies=1)
        copy = book.copies.first()
        update_copy_status(copy=copy, status=CopyStatus.ISSUED)
        assert book.status == "Fully Issued"

    def test_book_becomes_reserved_when_copy_held(self):
        book = make_book(total_copies=1)
        copy = book.copies.first()
        update_copy_status(copy=copy, status=CopyStatus.HELD)
        assert book.status == "Reserved"

    def test_add_copy_increments_total_copies(self):
        book = make_book(total_copies=1)
        add_copy(book=book)
        book.refresh_from_db()
        assert book.total_copies == 2
        assert book.copies.count() == 2


class TestBulkImport:
    def test_bulk_import_csv_valid_and_invalid_rows(self):
        import io
        from apps.catalogue.services import bulk_import_books
        from apps.catalogue.models import Book

        csv_content = (
            "accessionNumber,title,author,category,shelfLocation,totalCopies,department,price\n"
            "ACC-BULK-01,Quantum Mechanics,David Griffiths,Science,Shelf A1,2,Physics,450.00\n"
            "ACC-BULK-02,Principles of Macroeconomics,N. Gregory Mankiw,Commerce,Shelf B2,1,Economics,600.00\n"
            ",Missing Acc Book,Some Author,Science,Shelf C1,1,Physics,100\n"
            "ACC-BULK-03,,No Title Author,Arts,Shelf D1,1,History,200\n"
            "ACC-BULK-04,Invalid Cat Book,Author,UnknownCategory,Shelf E1,1,History,200\n"
        )
        file_obj = io.BytesIO(csv_content.encode("utf-8"))
        file_obj.name = "books.csv"

        result = bulk_import_books(file_obj=file_obj)
        assert result["created"] == 2
        assert result["skipped"] == 3
        assert len(result["errors"]) == 3

        book1 = Book.objects.get(accession_number="ACC-BULK-01")
        assert book1.title == "Quantum Mechanics"
        assert book1.copies.count() == 2

    def test_bulk_import_excel_xlsx(self):
        import io
        import openpyxl
        from apps.catalogue.services import bulk_import_books
        from apps.catalogue.models import Book

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Accession No", "Title", "Author", "Category", "Shelf Location", "Total Copies"])
        ws.append(["ACC-XLSX-01", "Calculus Early Transcendentals", "James Stewart", "Science", "Shelf S1", 3])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        buf.name = "books.xlsx"

        result = bulk_import_books(file_obj=buf)
        assert result["created"] == 1
        assert result["skipped"] == 0
        assert Book.objects.filter(accession_number="ACC-XLSX-01").exists()


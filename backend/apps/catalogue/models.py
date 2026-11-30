import uuid

from django.core.validators import MinValueValidator
from django.db import models


class BookCategory(models.TextChoices):
    ARTS = "Arts", "Arts"
    SCIENCE = "Science", "Science"
    COMMERCE = "Commerce", "Commerce"
    JOURNALS = "Journals and Magazines", "Journals and Magazines"


class BookClassification(models.TextChoices):
    SCIENCE = "Science", "Science"
    COMMERCE = "Commerce", "Commerce"
    ARTS = "Arts", "Arts"
    JOURNALS = "Journals", "Journals"
    CURRENT_AFFAIRS = "CurrentAffairs", "CurrentAffairs"
    OTHERS = "Others", "Others"


class BookDepartment(models.TextChoices):
    PHYSICS = "Physics", "Physics"
    CHEMISTRY = "Chemistry", "Chemistry"
    POLITICAL_SCIENCE = "Political Science", "Political Science"
    MATHEMATICS = "Mathematics", "Mathematics"
    BOTANY = "Botany", "Botany"
    ZOOLOGY = "Zoology", "Zoology"
    HISTORY = "History", "History"
    ECONOMICS = "Economics", "Economics"
    ODIA = "Odia", "Odia"
    ENGLISH = "English", "English"
    COMMERCE = "Commerce", "Commerce"
    COMPUTER_SCIENCE = "Computer Science", "Computer Science"
    EDUCATION = "Education", "Education"
    PHILOSOPHY = "Philosophy", "Philosophy"
    SANSKRIT = "Sanskrit", "Sanskrit"
    SOCIOLOGY = "Sociology", "Sociology"
    OTHERS = "Others", "Others"


class CopyStatus(models.TextChoices):
    AVAILABLE = "Available", "Available"
    HELD = "Held", "Held"
    ISSUED = "Issued", "Issued"
    LOST = "Lost", "Lost"
    DAMAGED = "Damaged", "Damaged"
    WITHDRAWN = "Withdrawn", "Withdrawn"


from django.db.models import Count, Q


class BookQuerySet(models.QuerySet):
    def with_availability(self):
        return self.annotate(
            annotated_available_copies=Count(
                "copies",
                filter=Q(copies__status=CopyStatus.AVAILABLE),
                distinct=True,
            )
        )


class Book(models.Model):
    """See src/types/book.ts. `available_copies`/`status` are derived, never
    stored, to avoid the drift the frontend's own in-memory recompute pattern
    already works around."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    accession_number = models.CharField(max_length=30, unique=True)
    title = models.CharField(max_length=255)
    author = models.CharField(max_length=255)
    category = models.CharField(max_length=30, choices=BookCategory.choices)
    classification = models.CharField(max_length=30, choices=BookClassification.choices)
    department = models.CharField(max_length=30, choices=BookDepartment.choices, blank=True, null=True)
    date_of_purchase = models.DateField(blank=True, null=True)
    price = models.DecimalField(
        max_digits=10, decimal_places=2, blank=True, null=True, validators=[MinValueValidator(0)]
    )
    subject = models.CharField(max_length=255, blank=True, null=True)
    isbn = models.CharField(max_length=20, blank=True, null=True)
    publisher = models.CharField(max_length=255, blank=True, null=True)
    edition = models.CharField(max_length=50, blank=True, null=True)
    total_copies = models.PositiveIntegerField(default=1)
    shelf_location = models.CharField(max_length=100)
    is_retired = models.BooleanField(default=False)
    library_use_only = models.BooleanField(default=False)
    cover_image = models.ImageField(upload_to="book_covers/", blank=True, null=True)
    back_cover_image = models.ImageField(upload_to="book_covers/", blank=True, null=True)
    acquisition_date = models.DateField(blank=True, null=True)
    acquisition_source = models.CharField(max_length=255, blank=True, null=True)
    added_date = models.DateField(auto_now_add=True)

    objects = BookQuerySet.as_manager()

    class Meta:
        ordering = ["title"]
        indexes = [
            models.Index(fields=["title"]),
            models.Index(fields=["author"]),
            models.Index(fields=["category"]),
            models.Index(fields=["classification"]),
            models.Index(fields=["department"]),
        ]

    def __str__(self):
        return f"{self.accession_number} - {self.title}"

    @property
    def available_copies(self) -> int:
        if hasattr(self, "annotated_available_copies"):
            return self.annotated_available_copies
        if hasattr(self, "avail_copies_count"):
            return self.avail_copies_count
        return self.copies.filter(status=CopyStatus.AVAILABLE).count()

    @property
    def status(self) -> str:
        if self.is_retired:
            return "Retired"
        if self.available_copies > 0:
            return "Available"
        if self.copies.filter(status=CopyStatus.HELD).exists() and not self.copies.filter(status=CopyStatus.ISSUED).exists():
            return "Reserved"
        return "Fully Issued"


class BookCopy(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    barcode = models.CharField(max_length=40, unique=True)
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="copies")
    copy_number = models.PositiveIntegerField()
    status = models.CharField(max_length=20, choices=CopyStatus.choices, default=CopyStatus.AVAILABLE)
    status_reason = models.CharField(max_length=255, blank=True, null=True)
    status_changed_date = models.DateTimeField(blank=True, null=True)
    shelf_location = models.CharField(max_length=100, blank=True, null=True)
    added_date = models.DateField(auto_now_add=True)

    class Meta:
        ordering = ["book_id", "copy_number"]
        unique_together = ("book", "copy_number")
        indexes = [models.Index(fields=["status"])]
        verbose_name_plural = "Book copies"

    def __str__(self):
        return self.barcode

    @property
    def accession_number(self) -> str:
        return self.book.accession_number


class BookImageType(models.TextChoices):
    FRONT = "front", "Front Page"
    BACK = "back", "Back Page"
    OTHER = "other", "Other Page"


class BookImage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="book_images/")
    image_type = models.CharField(max_length=20, choices=BookImageType.choices, default=BookImageType.OTHER)
    caption = models.CharField(max_length=255, blank=True, null=True)
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "created_at"]
        indexes = [models.Index(fields=["book", "image_type"])]

    def __str__(self):
        return f"{self.book_id} - {self.image_type} ({self.id})"

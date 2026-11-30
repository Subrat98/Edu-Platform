import uuid

from django.db import models


class LoanStatus(models.TextChoices):
    ACTIVE = "Active", "Active"
    RETURNED = "Returned", "Returned"


class FineStatus(models.TextChoices):
    PENDING = "Pending", "Pending"
    COLLECTED = "Collected", "Collected"
    WAIVED = "Waived", "Waived"


class ReservationStatus(models.TextChoices):
    WAITING = "Waiting", "Waiting"
    READY = "Ready", "Ready"
    EXPIRED = "Expired", "Expired"
    CANCELLED = "Cancelled", "Cancelled"
    FULFILLED = "Fulfilled", "Fulfilled"


class BookRequestStatus(models.TextChoices):
    PENDING = "Pending", "Pending"
    APPROVED = "Approved", "Approved"
    REJECTED = "Rejected", "Rejected"
    ISSUED = "Issued", "Issued"
    CANCELLED = "Cancelled", "Cancelled"
    EXPIRED = "Expired", "Expired"


class Loan(models.Model):
    """See src/types/loan.ts. No denormalized bookTitle/copyBarcode strings —
    the serializer joins through `book`/`copy` (Django has real joins; the
    frontend denormalizes only because it has none)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member = models.ForeignKey("members.Member", on_delete=models.PROTECT, related_name="loans")
    book = models.ForeignKey("catalogue.Book", on_delete=models.PROTECT, related_name="loans")
    copy = models.ForeignKey("catalogue.BookCopy", on_delete=models.PROTECT, related_name="loans")
    issue_date = models.DateField(auto_now_add=True)
    due_date = models.DateField()
    return_date = models.DateField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=LoanStatus.choices, default=LoanStatus.ACTIVE)
    renewal_count = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-issue_date"]
        indexes = [
            models.Index(fields=["member", "status"]),
            models.Index(fields=["due_date", "status"]),
            models.Index(fields=["book"]),
        ]

    def __str__(self):
        return f"Loan({self.book_id} -> {self.member_id})"


class Fine(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    loan = models.OneToOneField(Loan, on_delete=models.CASCADE, related_name="fine")
    overdue_days = models.PositiveIntegerField()
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    reason = models.CharField(max_length=255, blank=True, null=True)
    status = models.CharField(max_length=20, choices=FineStatus.choices, default=FineStatus.PENDING)
    created_date = models.DateTimeField(auto_now_add=True)
    collected_date = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ["-created_date"]
        indexes = [models.Index(fields=["status"])]

    def __str__(self):
        return f"Fine({self.loan_id}, {self.amount})"


class Reservation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member = models.ForeignKey("members.Member", on_delete=models.CASCADE, related_name="reservations")
    book = models.ForeignKey("catalogue.Book", on_delete=models.CASCADE, related_name="reservations")
    queue_position = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20, choices=ReservationStatus.choices, default=ReservationStatus.WAITING
    )
    reserved_date = models.DateField(auto_now_add=True)
    ready_date = models.DateField(blank=True, null=True)
    expiry_date = models.DateField(blank=True, null=True)

    class Meta:
        ordering = ["queue_position"]
        indexes = [models.Index(fields=["book", "status"])]

    def __str__(self):
        return f"Reservation({self.book_id}, {self.member_id}, #{self.queue_position})"


class BookRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    member = models.ForeignKey("members.Member", on_delete=models.CASCADE, related_name="requests")
    book = models.ForeignKey("catalogue.Book", on_delete=models.CASCADE, related_name="requests")
    requested_date = models.DateField(auto_now_add=True)
    requested_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=20, choices=BookRequestStatus.choices, default=BookRequestStatus.PENDING
    )
    held_copy = models.ForeignKey(
        "catalogue.BookCopy", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    ready_date = models.DateField(blank=True, null=True)
    expiry_date = models.DateField(blank=True, null=True)
    reject_reason = models.CharField(max_length=255, blank=True, null=True)
    loan = models.OneToOneField(
        Loan, on_delete=models.SET_NULL, null=True, blank=True, related_name="fulfilled_request"
    )

    class Meta:
        indexes = [
            models.Index(fields=["status", "expiry_date"]),
            models.Index(fields=["member", "book", "status"]),
        ]

    def __str__(self):
        return f"BookRequest({self.book_id}, {self.member_id})"

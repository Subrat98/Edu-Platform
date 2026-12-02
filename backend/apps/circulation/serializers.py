from rest_framework import serializers

from .models import BookRequest, Fine, Loan, Reservation


class LoanSerializer(serializers.ModelSerializer):
    memberId = serializers.CharField(source="member.member_id", read_only=True)
    accessionNumber = serializers.CharField(source="book.accession_number", read_only=True)
    bookId = serializers.PrimaryKeyRelatedField(source="book", read_only=True)
    bookTitle = serializers.CharField(source="book.title", read_only=True)
    copyBarcode = serializers.CharField(source="copy.barcode", read_only=True)
    issueDate = serializers.DateField(source="issue_date", read_only=True)
    dueDate = serializers.DateField(source="due_date", read_only=True)
    returnDate = serializers.DateField(source="return_date", read_only=True)
    renewalCount = serializers.IntegerField(source="renewal_count", read_only=True)
    fineId = serializers.SerializerMethodField()

    class Meta:
        model = Loan
        fields = [
            "id",
            "memberId",
            "accessionNumber",
            "bookId",
            "bookTitle",
            "copyBarcode",
            "issueDate",
            "dueDate",
            "returnDate",
            "status",
            "renewalCount",
            "fineId",
        ]

    def get_fineId(self, obj):
        fine = getattr(obj, "fine", None)
        return fine.id if fine else None


class IssueBookRequestSerializer(serializers.Serializer):
    memberId = serializers.CharField()
    accessionNumber = serializers.CharField()
    copyBarcode = serializers.CharField(required=False, allow_null=True, allow_blank=True)


class UpdateLoanSerializer(serializers.Serializer):
    dueDate = serializers.DateField(required=False)
    copyBarcode = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    accessionNumber = serializers.CharField(required=False, allow_null=True, allow_blank=True)


class FineSerializer(serializers.ModelSerializer):
    loanId = serializers.PrimaryKeyRelatedField(source="loan", read_only=True)
    memberId = serializers.CharField(source="loan.member.member_id", read_only=True)
    memberName = serializers.CharField(source="loan.member.name", read_only=True)
    bookTitle = serializers.CharField(source="loan.book.title", read_only=True)
    overdueDays = serializers.IntegerField(source="overdue_days", read_only=True)
    createdDate = serializers.DateTimeField(source="created_date", read_only=True)
    collectedDate = serializers.DateTimeField(source="collected_date", read_only=True)

    class Meta:
        model = Fine
        fields = [
            "id",
            "loanId",
            "memberId",
            "memberName",
            "bookTitle",
            "overdueDays",
            "amount",
            "reason",
            "status",
            "createdDate",
            "collectedDate",
        ]


class WaiveFineSerializer(serializers.Serializer):
    reason = serializers.CharField()


class ReservationSerializer(serializers.ModelSerializer):
    memberId = serializers.CharField(source="member.member_id", read_only=True)
    accessionNumber = serializers.CharField(source="book.accession_number", read_only=True)
    bookId = serializers.PrimaryKeyRelatedField(source="book", read_only=True)
    bookTitle = serializers.CharField(source="book.title", read_only=True)
    queuePosition = serializers.IntegerField(source="queue_position", read_only=True)
    reservedDate = serializers.DateField(source="reserved_date", read_only=True)
    readyDate = serializers.DateField(source="ready_date", read_only=True)
    expiryDate = serializers.DateField(source="expiry_date", read_only=True)

    class Meta:
        model = Reservation
        fields = [
            "id",
            "memberId",
            "accessionNumber",
            "bookId",
            "bookTitle",
            "queuePosition",
            "status",
            "reservedDate",
            "readyDate",
            "expiryDate",
        ]


class CreateReservationSerializer(serializers.Serializer):
    memberId = serializers.CharField()
    accessionNumber = serializers.CharField()


class BookRequestSerializer(serializers.ModelSerializer):
    memberId = serializers.CharField(source="member.member_id", read_only=True)
    accessionNumber = serializers.CharField(source="book.accession_number", read_only=True)
    bookId = serializers.PrimaryKeyRelatedField(source="book", read_only=True)
    bookTitle = serializers.CharField(source="book.title", read_only=True)
    requestedDate = serializers.DateField(source="requested_date", read_only=True)
    requestedAt = serializers.DateTimeField(source="requested_at", read_only=True)
    heldCopyBarcode = serializers.SerializerMethodField()
    readyDate = serializers.DateField(source="ready_date", read_only=True)
    expiryDate = serializers.DateField(source="expiry_date", read_only=True)
    rejectReason = serializers.CharField(source="reject_reason", read_only=True)
    loanId = serializers.PrimaryKeyRelatedField(source="loan", read_only=True)

    class Meta:
        model = BookRequest
        fields = [
            "id",
            "memberId",
            "accessionNumber",
            "bookId",
            "bookTitle",
            "requestedDate",
            "requestedAt",
            "status",
            "heldCopyBarcode",
            "readyDate",
            "expiryDate",
            "rejectReason",
            "loanId",
        ]

    def get_heldCopyBarcode(self, obj):
        return obj.held_copy.barcode if obj.held_copy else None


class CreateBookRequestSerializer(serializers.Serializer):
    accessionNumber = serializers.CharField()


class RejectRequestSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True)

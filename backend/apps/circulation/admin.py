from django.contrib import admin

from .models import BookRequest, Fine, Loan, Reservation


@admin.register(Loan)
class LoanAdmin(admin.ModelAdmin):
    list_display = ("member", "book", "copy", "issue_date", "due_date", "status")
    list_filter = ("status",)
    search_fields = ("member__member_id", "book__accession_number")


@admin.register(Fine)
class FineAdmin(admin.ModelAdmin):
    list_display = ("loan", "amount", "status", "created_date")
    list_filter = ("status",)


@admin.register(Reservation)
class ReservationAdmin(admin.ModelAdmin):
    list_display = ("member", "book", "queue_position", "status")
    list_filter = ("status",)


@admin.register(BookRequest)
class BookRequestAdmin(admin.ModelAdmin):
    list_display = ("member", "book", "status", "requested_date")
    list_filter = ("status",)

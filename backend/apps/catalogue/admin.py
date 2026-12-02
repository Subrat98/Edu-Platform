from django.contrib import admin

from .models import Book, BookCopy


class BookCopyInline(admin.TabularInline):
    model = BookCopy
    extra = 0
    readonly_fields = ("barcode", "copy_number", "added_date")


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ("accession_number", "title", "author", "category", "available_copies", "status")
    search_fields = ("accession_number", "title", "author", "isbn")
    list_filter = ("category", "classification", "department", "is_retired", "library_use_only")
    inlines = [BookCopyInline]


@admin.register(BookCopy)
class BookCopyAdmin(admin.ModelAdmin):
    list_display = ("barcode", "book", "copy_number", "status")
    list_filter = ("status",)
    search_fields = ("barcode",)

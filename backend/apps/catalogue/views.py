import csv
import functools
import operator
from decimal import Decimal, InvalidOperation

from django.db import models
from django.http import StreamingHttpResponse
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.core.choices import Action, Module, Role
from apps.core.permissions import HasModulePermission, _METHOD_TO_ACTION, can

from .models import Book, BookCopy, CopyStatus
from .serializers import BookCopySerializer, BookSerializer, CopyStatusUpdateSerializer
from .services import add_copy, bulk_import_books, update_copy_status


class BookPermission(BasePermission):
    """Permits any authenticated user (staff or student) to view books.

    Modifying books (create, edit, delete) requires staff module permissions.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        action_map = getattr(view, "permission_action_map", {})
        view_action = getattr(view, "action", None)
        action = action_map.get(view_action) or _METHOD_TO_ACTION.get(request.method)
        if action is None:
            return False
        return can(request.user.role, Module.BOOKS, action)


class BookSearchFilter(filters.SearchFilter):
    """Extends DRF SearchFilter so that if a search term is numeric, it also
    matches book.price in addition to the configured text search fields."""

    def filter_queryset(self, request, queryset, view):
        search_fields = self.get_search_fields(view, request)
        search_terms = self.get_search_terms(request)
        if not search_fields or not search_terms:
            return queryset

        orm_lookups = [
            self.construct_search(str(search_field), queryset)
            for search_field in search_fields
        ]

        conditions = []
        for search_term in search_terms:
            queries = [
                models.Q(**{orm_lookup: search_term})
                for orm_lookup in orm_lookups
            ]
            try:
                price_val = Decimal(search_term)
                queries.append(models.Q(price=price_val))
            except (InvalidOperation, ValueError):
                pass

            conditions.append(functools.reduce(operator.or_, queries))

        if conditions:
            queryset = queryset.filter(functools.reduce(operator.and_, conditions))
        return queryset


class _Echo:
    """A file-like object that merely returns what it's given — lets
    csv.writer stream rows without buffering the whole response."""

    def write(self, value):
        return value


class BookViewSet(viewsets.ModelViewSet):
    permission_module = Module.BOOKS
    permission_classes = [BookPermission]
    permission_action_map = {
        "delete_image": Action.EDIT,
    }
    queryset = Book.objects.all().order_by("accession_number")
    serializer_class = BookSerializer
    filter_backends = [DjangoFilterBackend, BookSearchFilter]
    filterset_fields = ["category", "classification", "department", "library_use_only", "is_retired"]
    search_fields = ["title", "author", "accession_number", "isbn", "subject", "publisher"]

    def get_queryset(self):
        qs = Book.objects.with_availability().prefetch_related("images").order_by("accession_number")
        if self.request.user.is_authenticated and self.request.user.role == Role.STUDENT:
            qs = qs.filter(is_retired=False)
        return qs

    @action(detail=True, methods=["delete"], url_path=r"images/(?P<image_id>[^/]+)")
    def delete_image(self, request, pk=None, image_id=None):
        book = self.get_object()
        if image_id == "front-cover":
            book.cover_image = None
            book.save(update_fields=["cover_image"])
            return Response(status=status.HTTP_204_NO_CONTENT)
        if image_id == "back-cover":
            book.back_cover_image = None
            book.save(update_fields=["back_cover_image"])
            return Response(status=status.HTTP_204_NO_CONTENT)
        deleted_count, _ = book.images.filter(id=image_id).delete()
        if deleted_count == 0:
            return Response({"detail": "Image not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["get", "post"], url_path="copies")
    def copies(self, request, pk=None):
        book = self.get_object()
        if request.method == "POST":
            copy = add_copy(book=book)
            return Response(BookCopySerializer(copy).data, status=status.HTTP_201_CREATED)
        return Response(BookCopySerializer(book.copies.all(), many=True).data)

    @action(detail=True, methods=["get"], url_path="barcode-labels")
    def barcode_labels(self, request, pk=None):
        book = self.get_object()
        data = [
            {
                "barcode": copy.barcode,
                "accessionNumber": book.accession_number,
                "title": book.title,
                "shelfLocation": copy.shelf_location or book.shelf_location,
            }
            for copy in book.copies.all()
        ]
        return Response(data)

    @action(detail=False, methods=["get"], url_path="export")
    def export_csv(self, request):
        queryset = self.filter_queryset(self.get_queryset())

        def rows():
            writer = csv.writer(_Echo())
            yield writer.writerow(
                ["Accession No", "Title", "Author", "Category", "Department", "Total Copies", "Available Copies", "Status"]
            )
            for book in queryset:
                yield writer.writerow(
                    [
                        book.accession_number,
                        book.title,
                        book.author,
                        book.category,
                        book.department or "",
                        book.total_copies,
                        book.available_copies,
                        book.status,
                    ]
                )

        response = StreamingHttpResponse(rows(), content_type="text/csv")
        response["Content-Disposition"] = "attachment; filename=books.csv"
        return response

    @action(detail=False, methods=["post"], url_path="bulk-import")
    def bulk_import(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response(
                {"detail": "An Excel or CSV file is required (field name 'file')."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        result = bulk_import_books(file_obj=file_obj)
        return Response(result)


class BookCopyViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet
):
    """GET /api/copies/?barcode=... — desk scan-preview lookup (look up a
    copy by scanned barcode before submitting an issue); PATCH /api/copies/{id}/
    changes a copy's status (Lost/Damaged/Withdrawn/etc)."""

    permission_module = Module.BOOKS
    permission_classes = [HasModulePermission]
    queryset = BookCopy.objects.select_related("book").all().order_by("id")
    serializer_class = BookCopySerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["barcode", "status"]

    def get_queryset(self):
        qs = super().get_queryset()
        status_param = self.request.query_params.get("status")
        if status_param and "," in status_param:
            statuses = [s.strip() for s in status_param.split(",") if s.strip()]
            return qs.filter(status__in=statuses)
        if self.request.query_params.get("special") == "true":
            return qs.filter(status__in=["Lost", "Damaged", "Withdrawn"])
        return qs

    def update(self, request, *args, **kwargs):
        copy = self.get_object()
        serializer = CopyStatusUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if "status" not in serializer.validated_data:
            return Response({"detail": "status is required."}, status=status.HTTP_400_BAD_REQUEST)
        result = update_copy_status(
            copy=copy,
            status=serializer.validated_data["status"],
            reason=serializer.validated_data.get("reason"),
        )
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(BookCopySerializer(result.data).data)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

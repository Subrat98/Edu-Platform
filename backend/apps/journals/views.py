import mimetypes

from django.db.models import F
from django.http import FileResponse, Http404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.choices import STAFF_ROLES, Action, Module
from apps.core.permissions import HasModulePermission

from .models import Journal, JournalDownload, JournalPublishStatus, JournalView
from .serializers import JournalSerializer


class JournalViewSet(viewsets.ModelViewSet):
    """Staff-managed e-book/e-journal catalogue, gated like physical books
    (Module.BOOKS, matching the frontend's `Journals (books.view)` nav entry).
    `published`/`download` are opened up to any authenticated user (including
    students) since the student portal browses/downloads published journals
    without any module grant."""

    permission_module = Module.BOOKS
    permission_classes = [HasModulePermission]
    permission_action_map = {"publish": Action.EDIT}
    queryset = Journal.objects.all()
    serializer_class = JournalSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["classification", "publish_status"]

    def get_permissions(self):
        if self.action in ("published", "download", "read", "retrieve"):
            return [IsAuthenticated()]
        return super().get_permissions()

    def retrieve(self, request, *args, **kwargs):
        journal = self.get_object()
        if journal.publish_status != JournalPublishStatus.PUBLISHED and request.user.role not in STAFF_ROLES:
            return Response({"detail": "This journal is not yet published."}, status=403)
        return Response(JournalSerializer(journal).data)

    def perform_create(self, serializer):
        serializer.save(uploaded_by=self.request.user)

    @action(detail=False, methods=["get"], url_path="published")
    def published(self, request):
        journals = Journal.objects.filter(publish_status=JournalPublishStatus.PUBLISHED)
        classification = request.query_params.get("classification")
        if classification:
            journals = journals.filter(classification=classification)
        return Response(JournalSerializer(journals, many=True).data)

    @action(detail=True, methods=["post"], url_path="publish")
    def publish(self, request, pk=None):
        journal = self.get_object()
        journal.publish_status = JournalPublishStatus.PUBLISHED
        journal.published_at = timezone.now()
        journal.save(update_fields=["publish_status", "published_at"])
        return Response(JournalSerializer(journal).data)

    @action(detail=True, methods=["get"], url_path="read")
    def read(self, request, pk=None):
        journal = self.get_object()
        if journal.publish_status != JournalPublishStatus.PUBLISHED and request.user.role not in STAFF_ROLES:
            return Response({"detail": "This journal is not yet published."}, status=403)

        if not journal.file:
            raise Http404("Journal file not found.")

        # Track unique view per user to prevent duplicate count on re-reading
        view_created = False
        if request.user.is_authenticated:
            _, view_created = JournalView.objects.get_or_create(journal=journal, user=request.user)
            if view_created:
                Journal.objects.filter(pk=journal.pk).update(view_count=F("view_count") + 1)
                journal.refresh_from_db(fields=["view_count"])

        filename = journal.file.name.rsplit("/", 1)[-1]
        content_type, _ = mimetypes.guess_type(journal.file.name)
        if not content_type:
            content_type = "application/octet-stream"

        response = FileResponse(journal.file.open("rb"), as_attachment=False, filename=filename, content_type=content_type)
        response["Content-Disposition"] = f'inline; filename="{filename}"'
        response["X-Journal-View-Count"] = str(journal.view_count)
        response["X-Journal-Download-Count"] = str(journal.download_count)
        response["X-View-Incremented"] = "true" if view_created else "false"
        return response

    @action(detail=True, methods=["get"], url_path="download")
    def download(self, request, pk=None):
        journal = self.get_object()
        if journal.publish_status != JournalPublishStatus.PUBLISHED and request.user.role not in STAFF_ROLES:
            return Response({"detail": "This journal is not yet published."}, status=403)

        if not journal.file:
            raise Http404("Journal file not found.")

        # Track unique download per user to prevent duplicate count on re-downloading
        dl_created = False
        if request.user.is_authenticated:
            _, dl_created = JournalDownload.objects.get_or_create(journal=journal, user=request.user)
            if dl_created:
                Journal.objects.filter(pk=journal.pk).update(download_count=F("download_count") + 1)
                journal.refresh_from_db(fields=["download_count"])

        filename = journal.file.name.rsplit("/", 1)[-1]
        content_type, _ = mimetypes.guess_type(journal.file.name)
        if not content_type:
            content_type = "application/octet-stream"

        response = FileResponse(journal.file.open("rb"), as_attachment=True, filename=filename, content_type=content_type)
        response["X-Journal-View-Count"] = str(journal.view_count)
        response["X-Journal-Download-Count"] = str(journal.download_count)
        response["X-Download-Incremented"] = "true" if dl_created else "false"
        return response

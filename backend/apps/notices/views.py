from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.core.choices import Module
from apps.core.permissions import HasModulePermission

from .models import Notice, TargetAudience
from .serializers import NoticeSerializer


class NoticeViewSet(viewsets.ModelViewSet):
    permission_module = Module.NOTICES
    permission_classes = [HasModulePermission]
    queryset = Notice.objects.all()
    serializer_class = NoticeSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["category", "target_audience"]

    def get_permissions(self):
        if self.action in ["retrieve", "live"]:
            return [AllowAny()]
        return super().get_permissions()

    def perform_create(self, serializer):
        notice = serializer.save(created_by=self.request.user)
        from apps.notifications.services import notify_notice_published

        notify_notice_published(notice)

    def perform_update(self, serializer):
        notice = serializer.save()
        from apps.notifications.services import notify_notice_published

        notify_notice_published(notice)

    def perform_destroy(self, instance):
        from django.contrib.contenttypes.models import ContentType
        from apps.notifications.models import Notification

        ct = ContentType.objects.get_for_model(instance)
        Notification.objects.filter(related_content_type=ct, related_object_id=instance.id).delete()
        instance.delete()

    @action(detail=False, methods=["get"], url_path="live", permission_classes=[AllowAny])
    def live(self, request):
        """Public endpoint — open to any user (including public landing page
        visitors and students) to view currently active announcements.
        Staff notices are private to only staff and will not show on the main dashboard."""
        notices = list(Notice.objects.live().filter(target_audience=TargetAudience.ALL))
        if not notices:
            default_notice = Notice.objects.filter(is_default=True, target_audience=TargetAudience.ALL).first()
            notices = [default_notice] if default_notice else []
        return Response(NoticeSerializer(notices, many=True).data)

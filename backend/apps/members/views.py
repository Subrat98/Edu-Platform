import csv

from django.http import StreamingHttpResponse
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.choices import Action, Module
from apps.core.permissions import HasModulePermission

from .models import Member, MemberBlockOverride
from .serializers import BlockOverrideRequestSerializer, MemberBlockOverrideSerializer, MemberSerializer
from .services import (
    bulk_import_members,
    clear_block_override,
    delete_member,
    evaluate_block_status,
    override_block,
)


class _Echo:
    def write(self, value):
        return value


class MemberViewSet(viewsets.ModelViewSet):
    permission_module = Module.MEMBERS
    permission_classes = [HasModulePermission]
    # override_block_action is POSTed but edits the member's block state
    # rather than creating a new resource — see HasModulePermission's docstring.
    permission_action_map = {"override_block_action": Action.EDIT}
    queryset = Member.objects.all()
    serializer_class = MemberSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["department", "status"]
    search_fields = ["name", "roll_number", "member_id", "email"]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        member = serializer.save()
        return Response(MemberSerializer(member).data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        member = self.get_object()
        result = delete_member(member=member)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], url_path="bulk-import")
    def bulk_import(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "A CSV file is required (field name 'file')."}, status=status.HTTP_400_BAD_REQUEST)
        result = bulk_import_members(csv_file=file_obj)
        return Response(result)

    @action(detail=True, methods=["get"], url_path="block-status")
    def block_status(self, request, pk=None):
        member = self.get_object()
        result = evaluate_block_status(member)
        override = MemberBlockOverride.objects.filter(member=member).first()
        return Response(
            {
                "isBlocked": result.is_blocked,
                "reasons": result.reasons,
                "isOverridden": result.is_overridden,
                "primaryReason": result.primary_reason,
                "override": MemberBlockOverrideSerializer(override).data if override else None,
            }
        )

    @action(detail=True, methods=["post", "delete"], url_path="override-block")
    def override_block_action(self, request, pk=None):
        member = self.get_object()
        if request.method == "DELETE":
            result = clear_block_override(member=member)
            if not result.ok:
                return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
            return Response(status=status.HTTP_204_NO_CONTENT)

        serializer = BlockOverrideRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = override_block(member=member, actor=request.user, reason=serializer.validated_data["reason"])
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"detail": "Block override applied."})

    @action(detail=False, methods=["get"], url_path="export")
    def export_csv(self, request):
        queryset = self.filter_queryset(self.get_queryset())

        def rows():
            writer = csv.writer(_Echo())
            yield writer.writerow(["Member ID", "Name", "Roll Number", "Department", "Email", "Phone", "Status"])
            for member in queryset:
                yield writer.writerow(
                    [member.member_id, member.name, member.roll_number, member.department, member.email, member.phone, member.status]
                )

        response = StreamingHttpResponse(rows(), content_type="text/csv")
        response["Content-Disposition"] = "attachment; filename=members.csv"
        return response

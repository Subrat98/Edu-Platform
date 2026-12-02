from rest_framework import serializers

from .models import Notice


class NoticeSerializer(serializers.ModelSerializer):
    publishDate = serializers.DateField(source="publish_date")
    expiryDate = serializers.DateField(source="expiry_date", required=False, allow_null=True)
    createdBy = serializers.SerializerMethodField()
    isDefault = serializers.BooleanField(source="is_default", required=False)
    targetAudience = serializers.CharField(source="target_audience", required=False, default="All")

    class Meta:
        model = Notice
        fields = [
            "id",
            "title",
            "content",
            "category",
            "targetAudience",
            "publishDate",
            "expiryDate",
            "createdBy",
            "isDefault",
        ]

    def get_createdBy(self, obj):
        if not obj.created_by:
            return None
        return f"{obj.created_by.name} ({obj.created_by.get_role_display()})"

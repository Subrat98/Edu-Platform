from rest_framework import serializers

from .models import Journal, JournalPublishStatus


class JournalSerializer(serializers.ModelSerializer):
    file = serializers.FileField(required=False)
    fileSize = serializers.IntegerField(source="file_size", read_only=True)
    publishStatus = serializers.ChoiceField(
        source="publish_status", choices=JournalPublishStatus.choices, required=False
    )
    uploadedBy = serializers.SerializerMethodField()
    uploadedAt = serializers.DateTimeField(source="uploaded_at", read_only=True)
    publishedAt = serializers.DateTimeField(source="published_at", read_only=True)
    downloadCount = serializers.IntegerField(source="download_count", read_only=True)
    viewCount = serializers.IntegerField(source="view_count", read_only=True)

    ALLOWED_EXTENSIONS = {".pdf", ".docx"}

    def validate_file(self, value):
        if not value:
            return value
        import os
        ext = os.path.splitext(value.name)[1].lower()
        if ext not in self.ALLOWED_EXTENSIONS:
            raise serializers.ValidationError(
                f"Unsupported file format '{ext}'. Only PDF (.pdf) and Word (.docx) documents are allowed."
            )
        if value.size > 50 * 1024 * 1024:
            raise serializers.ValidationError("File size cannot exceed 50 MB.")
        return value

    def validate(self, attrs):
        if not self.instance and not attrs.get("file"):
            raise serializers.ValidationError({"file": ["A document file is required when uploading a new journal."]})
        return attrs

    class Meta:
        model = Journal
        fields = [
            "id",
            "title",
            "author",
            "classification",
            "file",
            "fileSize",
            "publishStatus",
            "description",
            "uploadedBy",
            "uploadedAt",
            "publishedAt",
            "downloadCount",
            "viewCount",
        ]

    def get_uploadedBy(self, obj):
        if not obj.uploaded_by:
            return None
        return f"{obj.uploaded_by.name} ({obj.uploaded_by.get_role_display()})"

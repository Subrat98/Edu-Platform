from rest_framework import serializers

from apps.core.choices import Role

from .models import Member, MemberBlockOverride


class MemberSerializer(serializers.ModelSerializer):
    memberId = serializers.CharField(source="member_id", read_only=True)
    role = serializers.ChoiceField(choices=Role.choices, required=False, default=Role.STUDENT)
    rollNumber = serializers.CharField(source="roll_number")
    academicYear = serializers.CharField(source="academic_year", required=False, allow_null=True, allow_blank=True)
    joinDate = serializers.DateField(source="join_date", read_only=True)
    avatarUrl = serializers.ImageField(source="avatar", required=False, allow_null=True)
    isBlocked = serializers.SerializerMethodField()
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)
    temporaryPassword = serializers.CharField(source="_temporary_password", read_only=True, required=False)

    class Meta:
        model = Member
        fields = [
            "id",
            "memberId",
            "name",
            "role",
            "rollNumber",
            "department",
            "academicYear",
            "email",
            "phone",
            "status",
            "isBlocked",
            "joinDate",
            "avatarUrl",
            "password",
            "temporaryPassword",
        ]

    def get_isBlocked(self, obj):
        from .services import evaluate_block_status

        return evaluate_block_status(obj).is_blocked

    def create(self, validated_data):
        from .services import create_member

        result = create_member(**validated_data)
        if not result.ok:
            raise serializers.ValidationError({"detail": result.error})
        member = result.data["member"]
        member._temporary_password = result.data.get("temporaryPassword")
        return member

    def update(self, instance, validated_data):
        from .services import update_member

        result = update_member(member=instance, **validated_data)
        if not result.ok:
            raise serializers.ValidationError({"detail": result.error})
        return result.data


class BlockOverrideRequestSerializer(serializers.Serializer):
    reason = serializers.CharField()


class MemberBlockOverrideSerializer(serializers.ModelSerializer):
    overriddenBy = serializers.PrimaryKeyRelatedField(source="overridden_by", read_only=True)
    overriddenByName = serializers.CharField(source="overridden_by_name", read_only=True)
    overriddenAt = serializers.DateTimeField(source="overridden_at", read_only=True)

    class Meta:
        model = MemberBlockOverride
        fields = ["overriddenBy", "overriddenByName", "reason", "overriddenAt"]

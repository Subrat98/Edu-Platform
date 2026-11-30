from rest_framework import serializers

from apps.core.choices import USER_CREATABLE_ROLES

from .models import PermissionMatrixEntry, User


class UserSerializer(serializers.ModelSerializer):
    memberId = serializers.SerializerMethodField()
    avatarUrl = serializers.ImageField(source="avatar", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    lastLoginAt = serializers.DateTimeField(source="last_login", read_only=True)
    mustChangePassword = serializers.BooleanField(source="must_change_password", read_only=True)

    def get_memberId(self, obj):
        return obj.member.member_id if obj.member else None

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "name",
            "role",
            "status",
            "email",
            "phone",
            "address",
            "avatarUrl",
            "memberId",
            "createdAt",
            "lastLoginAt",
            "mustChangePassword",
        ]


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    name = serializers.CharField(min_length=2)

    class Meta:
        model = User
        fields = ["username", "password", "name", "role", "email", "phone", "address", "status"]

    def validate_role(self, value):
        if value not in USER_CREATABLE_ROLES:
            raise serializers.ValidationError(
                "Role must be one of: " + ", ".join(r.value for r in USER_CREATABLE_ROLES)
            )
        return value

    def create(self, validated_data):
        from .services import create_staff_user

        result = create_staff_user(**validated_data)
        if not result.ok:
            raise serializers.ValidationError({"detail": result.error})
        return result.data


class UserUpdateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, min_length=6)

    class Meta:
        model = User
        fields = ["name", "role", "email", "phone", "address", "status", "password"]
        extra_kwargs = {field: {"required": False} for field in ["name", "role", "email", "phone", "address", "status"]}

    def update(self, instance, validated_data):
        from .services import update_staff_user

        result = update_staff_user(user=instance, **validated_data)
        if not result.ok:
            raise serializers.ValidationError({"detail": result.error})
        return result.data


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    password = serializers.CharField(write_only=True)


class ChangePasswordSerializer(serializers.Serializer):
    currentPassword = serializers.CharField(write_only=True)
    newPassword = serializers.CharField(write_only=True, min_length=6)


class PasswordResetRequestSerializer(serializers.Serializer):
    username = serializers.CharField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField()
    newPassword = serializers.CharField(write_only=True, min_length=6)


class AdminResetPasswordSerializer(serializers.Serializer):
    newPassword = serializers.CharField(write_only=True, min_length=6, required=False, allow_blank=False)


class PermissionMatrixEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = PermissionMatrixEntry
        fields = ["role", "module", "action"]
        # The PUT view replaces the whole table (delete-all, then
        # bulk_create) rather than creating rows against existing ones, so
        # the auto-generated UniqueTogetherValidator would wrongly reject a
        # payload that re-submits an already-existing (role, module, action)
        # combination it's about to recreate.
        validators = []

from django.conf import settings
from django.db import transaction
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.choices import Action, Module, Role
from apps.core.permissions import (
    HasModulePermission,
    IsAdmin,
    IsAdminOrLibrarian,
    invalidate_permission_matrix_cache,
)

from .models import PermissionMatrixEntry, User
from .serializers import (
    AdminResetPasswordSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PermissionMatrixEntrySerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from .services import (
    admin_reset_password,
    authenticate_login,
    change_own_password,
    confirm_password_reset,
    delete_staff_user,
    issue_password_reset,
    toggle_user_status,
)


def _set_refresh_cookie(response: Response, raw_refresh: str) -> None:
    response.set_cookie(
        settings.JWT_REFRESH_COOKIE_NAME,
        raw_refresh,
        httponly=True,
        samesite="Lax",
        secure=not settings.DEBUG,
        path=settings.JWT_REFRESH_COOKIE_PATH,
    )


class LoginView(APIView):
    """POST /api/auth/login/ — unified staff/student login. A student's
    username is their roll number (see accounts.services.authenticate_login)."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = authenticate_login(**serializer.validated_data)
        if not result.ok:
            is_suspended = "Contact the library administrator" in result.error
            return Response({"detail": result.error}, status=403 if is_suspended else 401)

        user = result.data
        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        access = refresh.access_token
        access["role"] = user.role

        response = Response({"access": str(access), "user": UserSerializer(user).data})
        _set_refresh_cookie(response, str(refresh))
        return response


class PlatformSsoView(APIView):
    """POST /api/lms/auth/sso/ — exchanges a Super Admin / College Admin JWT for an LMS session."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        from rest_framework_simplejwt.authentication import JWTAuthentication
        from apps.core.choices import Role, UserStatus
        from apps.members.models import Member, MemberDepartment

        auth_res = JWTAuthentication().authenticate(request)
        if not auth_res:
            return Response({"detail": "Platform/Admin token required."}, status=status.HTTP_401_UNAUTHORIZED)
        platform_user, _ = auth_res
        if not (platform_user.is_superuser or platform_user.is_staff):
            return Response({"detail": "Admin privileges required."}, status=status.HTTP_403_FORBIDDEN)

        lms_user, created = User.objects.get_or_create(
            username=platform_user.username,
            defaults={
                "name": platform_user.get_full_name() or platform_user.username,
                "email": platform_user.email or "",
                "role": Role.ADMIN,
                "status": UserStatus.ACTIVE,
            },
        )
        if created:
            lms_user.set_unusable_password()
            lms_user.save(update_fields=["password"])
        if not lms_user.member:
            member_rec, _ = Member.objects.get_or_create(
                roll_number=lms_user.username,
                defaults={
                    "member_id": f"MEM-{lms_user.username.upper()}",
                    "name": lms_user.name,
                    "role": Role.ADMIN,
                    "department": MemberDepartment.ADMINISTRATION,
                    "email": lms_user.email or f"{lms_user.username}@ourcollege.edu.in",
                    "phone": "9876543210",
                },
            )
            lms_user.member = member_rec
            lms_user.save(update_fields=["member"])

        refresh = RefreshToken.for_user(lms_user)
        refresh["role"] = lms_user.role
        access = refresh.access_token
        access["role"] = lms_user.role
        response = Response({"access": str(access), "user": UserSerializer(lms_user).data})
        _set_refresh_cookie(response, str(refresh))
        return response


class RefreshView(APIView):
    """POST /api/auth/refresh/ — rotates the access token from the HttpOnly
    refresh cookie (never from the request body)."""

    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if not raw_refresh:
            return Response({"detail": "Refresh token missing."}, status=status.HTTP_401_UNAUTHORIZED)

        serializer = TokenRefreshSerializer(data={"refresh": raw_refresh})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, InvalidToken):
            return Response(
                {"detail": "Refresh token is invalid or expired."}, status=status.HTTP_401_UNAUTHORIZED
            )

        data = serializer.validated_data
        response = Response({"access": data["access"]})
        new_refresh = data.get("refresh")
        if new_refresh:
            _set_refresh_cookie(response, new_refresh)
        return response


class LogoutView(APIView):
    """POST /api/auth/logout/ — blacklists and clears the refresh cookie."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.JWT_REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(settings.JWT_REFRESH_COOKIE_NAME, path=settings.JWT_REFRESH_COOKIE_PATH)
        return response


class MeView(APIView):
    """GET /api/auth/me/ — returns the authenticated user, used by the
    frontend's boot-time flow after a silent token refresh (refresh gives a
    new access token but not the user object).
    PATCH /api/auth/me/ — updates the current user's own profile details."""

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data)


class ChangePasswordView(APIView):
    """POST /api/auth/change-password/ — self-service, requires current password."""

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = change_own_password(
            user=request.user,
            current_password=serializer.validated_data["currentPassword"],
            new_password=serializer.validated_data["newPassword"],
        )
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(UserSerializer(result.data).data)


class PasswordResetRequestView(APIView):
    """POST /api/auth/password-reset/request/ — admin-only, issues a token
    the admin relays to the target user out of band."""

    permission_classes = [IsAdminOrLibrarian]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(username=serializer.validated_data["username"]).first()
        if user is None:
            return Response({"detail": "No account found for that username."}, status=status.HTTP_404_NOT_FOUND)
        token = issue_password_reset(user=user)
        return Response({"token": token.token, "expiresAt": token.expires_at})


class PasswordResetConfirmView(APIView):
    """POST /api/auth/password-reset/confirm/ — consumes a reset token."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = confirm_password_reset(
            token=serializer.validated_data["token"],
            new_password=serializer.validated_data["newPassword"],
        )
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"detail": "Password has been reset."})


class UserViewSet(viewsets.ModelViewSet):
    """Staff account management (admin/librarian/staff/principal). Student
    accounts are provisioned via the members app, not managed here."""

    permission_classes = [HasModulePermission]
    permission_module = Module.USERS
    permission_action_map = {
        "toggle_status": Action.EDIT,
        "reset_password": Action.EDIT,
    }
    filter_backends = [filters.SearchFilter]
    search_fields = ["username", "name", "email"]
    queryset = User.objects.exclude(role=Role.STUDENT)

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in ("update", "partial_update"):
            return UserUpdateSerializer
        return UserSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        result = delete_staff_user(actor=request.user, target=instance)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"], url_path="toggle-status")
    def toggle_status(self, request, pk=None):
        target = self.get_object()
        result = toggle_user_status(actor=request.user, target=target)
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(UserSerializer(result.data).data)

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        target = self.get_object()
        serializer = AdminResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = admin_reset_password(
            target=target, new_password=serializer.validated_data.get("newPassword")
        )
        if not result.ok:
            return Response({"detail": result.error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            {
                "user": UserSerializer(result.data["user"]).data,
                "temporaryPassword": result.data["temporaryPassword"],
            }
        )


class PermissionMatrixView(APIView):
    """GET/PUT /api/settings/permission-matrix/ — the admin-editable RBAC
    matrix backing apps.core.permissions.HasModulePermission.

    GET is open to any authenticated user: every role needs to read the
    (non-sensitive) matrix client-side to drive its own UI (useCan()/<Can>),
    mirroring how the frontend currently gives every role an in-memory copy
    of the whole matrix. Only PUT (editing it) is admin/librarian-only."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get(self, request):
        entries = PermissionMatrixEntry.objects.all()
        return Response(PermissionMatrixEntrySerializer(entries, many=True).data)

    @transaction.atomic
    def put(self, request):
        serializer = PermissionMatrixEntrySerializer(data=request.data, many=True)
        serializer.is_valid(raise_exception=True)
        PermissionMatrixEntry.objects.all().delete()
        PermissionMatrixEntry.objects.bulk_create(
            PermissionMatrixEntry(**item) for item in serializer.validated_data
        )
        invalidate_permission_matrix_cache()
        entries = PermissionMatrixEntry.objects.all()
        return Response(PermissionMatrixEntrySerializer(entries, many=True).data)

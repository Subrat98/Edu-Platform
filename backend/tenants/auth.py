from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken


class TenantOrLmsJWTAuthentication(JWTAuthentication):
    """Resolve LMS tokens against `apps.accounts.models.User` and CMS/Admin tokens against `auth.User`."""

    def authenticate(self, request):
        self._is_lms_request = request.path.startswith('/api/lms/')
        return super().authenticate(request)

    def get_user(self, validated_token):
        if getattr(self, '_is_lms_request', False):
            from apps.accounts.models import User as LmsUser

            user_id = validated_token.get('user_id')
            if not user_id:
                raise InvalidToken('Token contained no recognizable user identification')
            user = LmsUser.objects.filter(pk=user_id).first()
            if user is None:
                raise AuthenticationFailed('User not found', code='user_not_found')
            if not user.is_active:
                raise AuthenticationFailed('User is inactive', code='user_inactive')
            return user
        return super().get_user(validated_token)

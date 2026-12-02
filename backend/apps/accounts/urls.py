from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("users", views.UserViewSet, basename="user")

auth_urlpatterns = [
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("sso/", views.PlatformSsoView.as_view(), name="auth-sso"),
    path("refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("change-password/", views.ChangePasswordView.as_view(), name="auth-change-password"),
    path("password-reset/request/", views.PasswordResetRequestView.as_view(), name="auth-password-reset-request"),
    path("password-reset/confirm/", views.PasswordResetConfirmView.as_view(), name="auth-password-reset-confirm"),
]

settings_urlpatterns = [
    path("permission-matrix/", views.PermissionMatrixView.as_view(), name="permission-matrix"),
]

urlpatterns = [
    *router.urls,
]

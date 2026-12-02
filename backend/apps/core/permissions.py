"""
RBAC enforcement mirroring src/access/permissions.ts (`can()`), src/access/useCan.ts,
and src/routes/RequirePermission.tsx. The frontend's own RequirePermission guard
says it plainly: "Client-side only — a real backend must enforce the same rule
on every request." This module is that enforcement.
"""
from django.core.cache import cache
from rest_framework.permissions import BasePermission

from apps.core.choices import Action, Role

PERMISSION_MATRIX_CACHE_KEY = "accounts:permission_matrix"
# TTL is just a safety net; the authoritative invalidation is the post_save/
# post_delete signal on PermissionMatrixEntry (see apps/accounts/signals.py).
PERMISSION_MATRIX_CACHE_TTL = 60 * 60

_METHOD_TO_ACTION = {
    "GET": Action.VIEW,
    "HEAD": Action.VIEW,
    "OPTIONS": Action.VIEW,
    "POST": Action.CREATE,
    "PUT": Action.EDIT,
    "PATCH": Action.EDIT,
    "DELETE": Action.DELETE,
}


def get_permission_matrix():
    """Returns {(role, module, action): True} built from PermissionMatrixEntry,
    cached in Redis."""
    matrix = cache.get(PERMISSION_MATRIX_CACHE_KEY)
    if matrix is None:
        from apps.accounts.models import PermissionMatrixEntry

        matrix = {
            (entry.role, entry.module, entry.action): True
            for entry in PermissionMatrixEntry.objects.all()
        }
        cache.set(PERMISSION_MATRIX_CACHE_KEY, matrix, PERMISSION_MATRIX_CACHE_TTL)
    return matrix


def invalidate_permission_matrix_cache():
    cache.delete(PERMISSION_MATRIX_CACHE_KEY)


def can(role, module, action):
    if not role:
        return False
    return get_permission_matrix().get((role, module, action), False)


class HasModulePermission(BasePermission):
    """Generic module-permission check for staff-area ViewSets.

    The view must set `permission_module` to one of apps.core.choices.Module,
    e.g.:

        class BookViewSet(ModelViewSet):
            permission_module = Module.BOOKS

    The HTTP method is mapped to an action by default (GET->view, POST->create,
    PUT/PATCH->edit, DELETE->delete), matching RequirePermission's usage in
    the frontend router. This default is wrong for custom @action endpoints
    that are POSTed but semantically *edit* an existing resource rather than
    create a new one (e.g. approving a request, waiving a fine) — several
    matrix rows grant `edit` without `create` (e.g. admin/librarian have
    fines:[view, edit] but no fines:create at all), so a view exposing such
    an action must override the action via `permission_action_map`:

        class FineViewSet(ModelViewSet):
            permission_module = Module.FINES
            permission_action_map = {"waive": Action.EDIT, "collect": Action.EDIT}

    The map key is the view's `action` name (the Python method name for a
    custom @action, or "list"/"create"/"retrieve"/"update"/"partial_update"/
    "destroy" for the standard ones), not the URL path.
    """

    message = "You do not have permission to perform this action."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        module = getattr(view, "permission_module", None)
        if module is None:
            raise AssertionError(
                f"{view.__class__.__name__} must set `permission_module` to use HasModulePermission."
            )
        action_map = getattr(view, "permission_action_map", {})
        view_action = getattr(view, "action", None)
        action = action_map.get(view_action) or _METHOD_TO_ACTION.get(request.method)
        if action is None:
            return False
        return can(request.user.role, module, action)


class IsAdmin(BasePermission):
    message = "Only Administrators can perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == Role.ADMIN
        )


class IsAdminOrLibrarian(BasePermission):
    message = "Only Administrators and Librarians can perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in (Role.ADMIN, Role.LIBRARIAN)
        )


class IsStudent(BasePermission):
    message = "This endpoint is only available to student accounts."

    def has_permission(self, request, view):
        return bool(
            request.user and request.user.is_authenticated and request.user.role == Role.STUDENT
        )


class IsOwnMemberRecord(BasePermission):
    """Object-level check for student self-service endpoints: the
    authenticated student's linked Member record must match the object's
    member (or the object itself, if it *is* the Member)."""

    message = "You can only access your own records."

    def has_object_permission(self, request, view, obj):
        member = getattr(request.user, "member", None)
        if member is None:
            return False
        obj_member = obj if obj.__class__.__name__ == "Member" else getattr(obj, "member", None)
        return obj_member is not None and member.pk == obj_member.pk

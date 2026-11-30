"""
Shared enums used across apps. Kept here (rather than inside `accounts`) so that
every app owning a permission-gated ViewSet can reference `Module` without a
dependency on the `accounts` app, and so `PermissionMatrixEntry` (accounts) can
reference `Role`/`Module`/`Action` without pulling in app-specific models.

Mirrors src/access/permissions.ts exactly.
"""
from django.db import models


class Role(models.TextChoices):
    ADMIN = "admin", "Administrator"
    LIBRARIAN = "librarian", "Librarian"
    STAFF = "staff", "Staff"
    PRINCIPAL = "principal", "Principal"
    STUDENT = "student", "Student"


STAFF_ROLES = [Role.ADMIN, Role.LIBRARIAN, Role.STAFF, Role.PRINCIPAL]

# Admin is never directly creatable/promotable via the user-management API —
# enforced in apps/accounts/services.py (ensure_single_admin_on_create).
USER_CREATABLE_ROLES = [Role.LIBRARIAN, Role.STAFF, Role.PRINCIPAL]


class UserStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    SUSPENDED = "suspended", "Suspended"


class Module(models.TextChoices):
    BOOKS = "books", "Books"
    CIRCULATION = "circulation", "Circulation"
    MEMBERS = "members", "Members"
    RESERVATIONS = "reservations", "Reservations"
    FINES = "fines", "Fines"
    REPORTS = "reports", "Reports"
    LIBRARY_SETTINGS = "librarySettings", "Library Settings"
    NOTICES = "notices", "Notices"
    USERS = "users", "Staff & Users"


class Action(models.TextChoices):
    VIEW = "view", "View"
    CREATE = "create", "Create"
    EDIT = "edit", "Edit"
    DELETE = "delete", "Delete"


def build_default_permission_matrix():
    """Python port of buildDefaultMatrix() from src/access/permissions.ts.
    Returns a flat list of (role, module, action) grants, used to seed
    PermissionMatrixEntry in a data migration."""
    full_admin = {
        Module.BOOKS: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
        Module.CIRCULATION: [Action.VIEW, Action.CREATE, Action.EDIT],
        Module.MEMBERS: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
        Module.RESERVATIONS: [Action.VIEW, Action.CREATE, Action.EDIT],
        Module.FINES: [Action.VIEW, Action.EDIT],
        Module.REPORTS: [Action.VIEW],
        Module.LIBRARY_SETTINGS: [Action.VIEW, Action.EDIT],
        Module.NOTICES: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
        Module.USERS: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
    }
    librarian = {
        Module.BOOKS: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
        Module.CIRCULATION: [Action.VIEW, Action.CREATE, Action.EDIT],
        Module.MEMBERS: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
        Module.RESERVATIONS: [Action.VIEW, Action.CREATE, Action.EDIT],
        Module.FINES: [Action.VIEW, Action.EDIT],
        Module.REPORTS: [Action.VIEW],
        Module.LIBRARY_SETTINGS: [Action.VIEW, Action.EDIT],
        Module.NOTICES: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
        Module.USERS: [Action.VIEW, Action.CREATE, Action.EDIT, Action.DELETE],
    }
    staff = {
        Module.BOOKS: [Action.VIEW],
        Module.CIRCULATION: [Action.VIEW, Action.CREATE, Action.EDIT],
        Module.RESERVATIONS: [Action.VIEW, Action.CREATE, Action.EDIT],
        Module.FINES: [Action.VIEW],
        Module.NOTICES: [Action.VIEW],
    }
    principal = {
        Module.BOOKS: [Action.VIEW],
        Module.FINES: [Action.VIEW],
        Module.REPORTS: [Action.VIEW],
        Module.NOTICES: [Action.VIEW],
    }
    matrix_by_role = {
        Role.ADMIN: full_admin,
        Role.LIBRARIAN: librarian,
        Role.STAFF: staff,
        Role.PRINCIPAL: principal,
        Role.STUDENT: {},
    }
    grants = []
    for role, module_actions in matrix_by_role.items():
        for module, actions in module_actions.items():
            for action in actions:
                grants.append((role.value, module.value, action.value))
    return grants

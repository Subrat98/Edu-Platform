from django.db import migrations

from apps.core.choices import Action, Module, Role


def seed_users_module_permissions(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    for action in [Action.VIEW.value, Action.CREATE.value, Action.EDIT.value, Action.DELETE.value]:
        PermissionMatrixEntry.objects.using(schema_editor.connection.alias).get_or_create(
            role=Role.ADMIN.value,
            module=Module.USERS.value,
            action=action,
        )
        PermissionMatrixEntry.objects.using(schema_editor.connection.alias).get_or_create(
            role=Role.LIBRARIAN.value,
            module=Module.USERS.value,
            action=action,
        )


def unseed_users_module_permissions(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).filter(
        module=Module.USERS.value,
    ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0006_assign_librarian_members"),
    ]

    operations = [
        migrations.RunPython(seed_users_module_permissions, unseed_users_module_permissions),
    ]


from django.db import migrations

from apps.core.choices import Action, Module, Role


def grant_members_permissions(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).filter(
        role=Role.STAFF.value,
        module=Module.MEMBERS.value,
    ).delete()
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).filter(
        role=Role.LIBRARIAN.value,
        module=Module.MEMBERS.value,
        action__in=[Action.CREATE.value, Action.EDIT.value, Action.DELETE.value],
    ).delete()
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).get_or_create(
        role=Role.LIBRARIAN.value,
        module=Module.MEMBERS.value,
        action=Action.VIEW.value,
    )


def revoke_members_permissions(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).filter(
        role=Role.LIBRARIAN.value,
        module=Module.MEMBERS.value,
    ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_user_address"),
    ]

    operations = [
        migrations.RunPython(grant_members_permissions, revoke_members_permissions),
    ]


from django.db import migrations

from apps.core.choices import Action, Module, Role


def grant_librarian_member_permissions(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    for action in [Action.CREATE.value, Action.EDIT.value, Action.DELETE.value]:
        PermissionMatrixEntry.objects.using(schema_editor.connection.alias).get_or_create(
            role=Role.LIBRARIAN.value,
            module=Module.MEMBERS.value,
            action=action,
        )


def revoke_librarian_member_permissions(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).filter(
        role=Role.LIBRARIAN.value,
        module=Module.MEMBERS.value,
        action__in=[Action.CREATE.value, Action.EDIT.value, Action.DELETE.value],
    ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0005_grant_librarian_members"),
    ]

    operations = [
        migrations.RunPython(grant_librarian_member_permissions, revoke_librarian_member_permissions),
    ]


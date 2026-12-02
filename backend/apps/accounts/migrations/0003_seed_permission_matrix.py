from django.db import migrations

from apps.core.choices import build_default_permission_matrix


def seed_matrix(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).bulk_create(
        [
            PermissionMatrixEntry(role=role, module=module, action=action)
            for role, module, action in build_default_permission_matrix()
        ]
    )


def unseed_matrix(apps, schema_editor):
    PermissionMatrixEntry = apps.get_model("accounts", "PermissionMatrixEntry")
    PermissionMatrixEntry.objects.using(schema_editor.connection.alias).all().delete()


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_initial"),
    ]

    operations = [
        migrations.RunPython(seed_matrix, unseed_matrix),
    ]

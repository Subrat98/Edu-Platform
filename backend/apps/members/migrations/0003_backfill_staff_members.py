from django.db import migrations


def backfill_staff_members(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    Member = apps.get_model("members", "Member")

    for user in User.objects.filter(member__isnull=True):
        roll = user.username
        member = Member.objects.filter(roll_number=roll).first()
        if not member:
            role = user.role or "student"
            if role in ["admin", "principal"]:
                dept = "Administration"
            elif role == "librarian":
                dept = "Library"
            elif role == "staff":
                dept = "Administration"
            else:
                dept = "Science"

            count = Member.objects.count() + 1001
            member_id = f"MEM-{count}"
            while Member.objects.filter(member_id=member_id).exists():
                count += 1
                member_id = f"MEM-{count}"

            member = Member.objects.create(
                member_id=member_id,
                name=user.name or user.username,
                role=role,
                roll_number=roll,
                department=dept,
                email=user.email or f"{user.username}@pscollege.ac.in",
                phone=user.phone or "",
                status="Active" if user.status == "active" else "Inactive",
            )
        user.member = member
        user.save(update_fields=["member"])


def reverse_backfill(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ('members', '0002_member_role_alter_member_department_and_more'),
        ('accounts', '0005_grant_librarian_members'),
    ]

    operations = [
        migrations.RunPython(backfill_staff_members, reverse_backfill),
    ]


from django.db import migrations


def update_classifications(apps, schema_editor):
    Book = apps.get_model("catalogue", "Book")
    Book.objects.filter(classification="Stream - Science").update(classification="Science")
    Book.objects.filter(classification="Stream - Arts").update(classification="Arts")
    Book.objects.filter(classification="Current Affairs").update(classification="CurrentAffairs")
    Book.objects.filter(classification="Course", category="Commerce").update(classification="Commerce")
    Book.objects.filter(classification="Course", category="Science").update(classification="Science")
    Book.objects.filter(classification="Course", category="Arts").update(classification="Arts")
    Book.objects.filter(classification="Course").update(classification="Others")


class Migration(migrations.Migration):
    dependencies = [
        ("catalogue", "0004_alter_book_classification"),
    ]

    operations = [
        migrations.RunPython(update_classifications, reverse_code=migrations.RunPython.noop),
    ]


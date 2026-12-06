# R0: riders have a name; existing riders get their account name.
from django.db import migrations, models


def backfill(apps, schema_editor):
    Rider = apps.get_model("riders", "Rider")
    Account = apps.get_model("accounts", "Account")
    db = schema_editor.connection.alias
    names = dict(Account.objects.using(db).values_list("user_id", "name"))
    for rider in Rider.objects.using(db).filter(name=""):
        name = (names.get(rider.user_id) or "").strip()
        if name:
            Rider.objects.using(db).filter(pk=rider.pk).update(name=name)


class Migration(migrations.Migration):
    dependencies = [
        ("riders", "0002_dispatch"),
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="rider",
            name="name",
            field=models.CharField(blank=True, default="", max_length=120),
        ),
        migrations.RunPython(backfill, reverse_code=migrations.RunPython.noop),
    ]

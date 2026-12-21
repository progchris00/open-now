# UI37-2: highlight riders carrying this much cash or more (0 turns it off).
from django.db import migrations

VALUES = {"rider_cash_alert": 3000}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in VALUES.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=VALUES
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0034_admin_idle_minutes")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

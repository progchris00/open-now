# M2: today's check-in answer can be changed until this hour (Manila).
from django.db import migrations

CHANGE_SETTINGS = {"checkin_change_until": 20}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in CHANGE_SETTINGS.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=CHANGE_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0007_idempotency_settings")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

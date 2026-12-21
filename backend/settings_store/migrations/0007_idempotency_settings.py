# How long an Idempotency-Key answer is kept (S4-03.2).
from django.db import migrations

IDEMPOTENCY_SETTINGS = {"idempotency_key_days": 7}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in IDEMPOTENCY_SETTINGS.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=IDEMPOTENCY_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0006_unusual_settings")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

# UI15-5: poke a shop that hasn't checked in (SMS off by default; it costs money).
from django.db import migrations

VALUES = {"poke_sms_enabled": False, "poke_cooldown_minutes": 15}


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
    dependencies = [("settings_store", "0032_delivery_photo_required")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

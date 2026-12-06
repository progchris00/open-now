# L1: live chat SMS nudges and how long messages are kept.
from django.db import migrations

PICKUP = {
    "chat_sms_enabled": True,
    "chat_sms_after_minutes": 5,
    "chat_sms_cooldown_minutes": 60,
    "chat_keep_days": 180,
}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in PICKUP.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=PICKUP
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0024_online_payment")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

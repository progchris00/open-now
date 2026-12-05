# G1: days a pickup photo is kept before it is deleted.
from django.db import migrations

PICKUP = {"proof_photo_keep_days": 90}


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
    dependencies = [("settings_store", "0013_pickup_photo_max_mb")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

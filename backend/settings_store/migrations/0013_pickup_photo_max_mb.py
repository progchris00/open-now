# R2: the largest proof-of-pickup photo a rider may upload.
from django.db import migrations

PICKUP = {"pickup_photo_max_mb": 5}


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
    dependencies = [("settings_store", "0012_order_code_minutes")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

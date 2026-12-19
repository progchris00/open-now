# A4: round delivery fees up to this many pesos (0 = off).
from django.db import migrations

PICKUP = {"delivery_fee_round_to": 0}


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
    dependencies = [("settings_store", "0014_proof_photo_keep_days")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

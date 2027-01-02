# C8: days a deleted Senior/PWD ID is kept after its last order.
from django.db import migrations

PICKUP = {"discount_id_keep_days": 30}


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
    dependencies = [("settings_store", "0021_saved_addresses_max")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

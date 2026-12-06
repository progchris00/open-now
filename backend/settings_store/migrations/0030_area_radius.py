# AD1: bounds for an area's radius on the map.
from django.db import migrations

PICKUP = {
    "area_radius_min_km": 1,
    "area_radius_max_km": 30,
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
    dependencies = [("settings_store", "0029_remove_checkin_change_until")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

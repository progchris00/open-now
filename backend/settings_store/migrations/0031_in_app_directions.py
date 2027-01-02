# RD1: in-app directions on our own map.
from django.db import migrations

PICKUP = {
    "in_app_directions_enabled": True,
    "route_cache_seconds": 60,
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
    dependencies = [("settings_store", "0030_area_radius")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

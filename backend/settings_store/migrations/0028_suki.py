# T3: Balik Suki points.
from django.db import migrations

PICKUP = {
    "suki_min_peso_per_point": 10,
    "suki_max_multiplier": 2,
    "suki_pending_hours": 24,
    "suki_points_expire_days": 365,
    "suki_wind_down_days": 30,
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
    dependencies = [("settings_store", "0027_cod_caps")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

# T1: customer tiers and strikes.
from django.db import migrations

PICKUP = {
    "tier_window_days": 180,
    "tier_silver_orders": 5,
    "tier_gold_orders": 15,
    "tier_diamond_orders": 40,
    "tier_min_order_value": 100,
    "strike_days": 90,
    "strike_cod_off_days": 30,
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
    dependencies = [("settings_store", "0025_chat")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

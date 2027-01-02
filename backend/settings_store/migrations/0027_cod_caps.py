# T2: cash limits per tier and the down payment.
from django.db import migrations

PICKUP = {
    "cod_cap_basic": 1000,
    "cod_cap_silver": 2000,
    "cod_cap_gold": 3500,
    "cod_cap_diamond": 5000,
    "downpayment_percent": 50,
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
    dependencies = [("settings_store", "0026_tiers")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

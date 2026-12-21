# P1: online payment to the shop's QR replaces the locked payment_method.
from django.db import migrations

PICKUP = {
    "online_payment_enabled": True,
    "online_pay_minutes": 15,
    "online_confirm_minutes": 10,
    "refund_due_hours": 24,
}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key="payment_method"
    ).delete()
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in PICKUP.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=PICKUP
    ).delete()
    Setting.objects.using(schema_editor.connection.alias).get_or_create(
        key="payment_method", defaults={"value": "cod"}
    )


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0023_reviews")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

# What makes an order unusual (S3-02.1): one line of at least
# unusual_item_quantity of an item, or the customer's
# unusual_orders_per_hour-th order within an hour.
from django.db import migrations

UNUSUAL_SETTINGS = {
    "unusual_item_quantity": 10,
    "unusual_orders_per_hour": 3,
}


def seed_unusual_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    database = schema_editor.connection.alias
    Setting.objects.using(database).bulk_create(
        [Setting(key=key, value=value) for key, value in UNUSUAL_SETTINGS.items()]
    )


def remove_unusual_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=UNUSUAL_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0005_rider_settings")]

    operations = [
        migrations.RunPython(
            seed_unusual_settings, reverse_code=remove_unusual_settings
        )
    ]

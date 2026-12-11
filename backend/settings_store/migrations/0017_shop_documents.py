# M6: shop profile completeness and document expiry.
from django.db import migrations

PICKUP = {
    "shop_min_products": 3,
    "document_reminder_days": "30,7",
    "document_grace_days": 30,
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
    dependencies = [("settings_store", "0016_shop_staff_max")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

# M9: minutes the shop has to undo an order step tapped by mistake.
from django.db import migrations

PICKUP = {"status_undo_minutes": 2}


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
    dependencies = [("settings_store", "0017_shop_documents")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

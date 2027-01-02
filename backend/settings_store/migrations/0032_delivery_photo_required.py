# UI11-3: riders photograph the package at the door before Delivered.
from django.db import migrations

VALUES = {"delivery_photo_required": True}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in VALUES.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=VALUES
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0031_in_app_directions")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

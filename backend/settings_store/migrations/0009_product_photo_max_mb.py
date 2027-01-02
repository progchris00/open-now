# M3: the largest product or shop photo a merchant may upload.
from django.db import migrations

PHOTO_SETTINGS = {"product_photo_max_mb": 3}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in PHOTO_SETTINGS.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=PHOTO_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0008_checkin_change_until")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

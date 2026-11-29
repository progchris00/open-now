# The rider orientation video (S3-07.1). A placeholder link; set the real
# video in the admin settings.
from django.db import migrations

RIDER_SETTINGS = {
    "rider_orientation_url": "https://openow.online/rider-orientation",
}


def seed_rider_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    database = schema_editor.connection.alias
    Setting.objects.using(database).bulk_create(
        [Setting(key=key, value=value) for key, value in RIDER_SETTINGS.items()]
    )


def remove_rider_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=RIDER_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0004_id_photo_settings")]

    operations = [
        migrations.RunPython(seed_rider_settings, reverse_code=remove_rider_settings)
    ]

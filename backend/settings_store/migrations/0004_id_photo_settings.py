# The largest valid-ID photo (S2-03.1). A placeholder value; change it in
# the admin settings, not here.
from django.db import migrations

ID_PHOTO_SETTINGS = {
    "id_photo_max_mb": 5,
}


def seed_id_photo_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    database = schema_editor.connection.alias
    Setting.objects.using(database).bulk_create(
        [Setting(key=key, value=value) for key, value in ID_PHOTO_SETTINGS.items()]
    )


def remove_id_photo_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=ID_PHOTO_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0003_sign_in_settings")]

    operations = [
        migrations.RunPython(
            seed_id_photo_settings, reverse_code=remove_id_photo_settings
        )
    ]

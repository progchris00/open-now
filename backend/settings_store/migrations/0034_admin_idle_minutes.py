# UI36-2: sign admins out after this many minutes without activity.
from django.db import migrations

VALUES = {"admin_idle_minutes": 30}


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
    dependencies = [("settings_store", "0033_poke")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

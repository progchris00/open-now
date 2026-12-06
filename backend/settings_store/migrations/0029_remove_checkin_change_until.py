# Today's check-in answer can change at any hour: the lock setting goes.
from django.db import migrations


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key="checkin_change_until"
    ).delete()


def restore(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).get_or_create(
        key="checkin_change_until", defaults={"value": 20}
    )


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0028_suki")]

    operations = [migrations.RunPython(remove, reverse_code=restore)]

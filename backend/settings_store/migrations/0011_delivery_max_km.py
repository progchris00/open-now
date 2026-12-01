# C1: the checkout map warns when the pin is farther than this from the shop.
from django.db import migrations

MAP_SETTINGS = {"delivery_max_km": 10}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in MAP_SETTINGS.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=MAP_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0010_senior_pwd_floor")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

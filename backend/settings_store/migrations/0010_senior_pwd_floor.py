# M4: shops set their own Senior/PWD percent, never below this floor (the
# 20 % of RA 9994 and RA 10754).
from django.db import migrations

FLOOR = {"senior_pwd_discount_min_percent": 20}


def seed(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).bulk_create(
        [Setting(key=key, value=value) for key, value in FLOOR.items()]
    )


def remove(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(key__in=FLOOR).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0009_product_photo_max_mb")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

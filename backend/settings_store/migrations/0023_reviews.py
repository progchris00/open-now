# C9: the review window and how many reviews before a shop shows its average.
from django.db import migrations

PICKUP = {"review_window_days": 7, "review_min_count": 3}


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
    dependencies = [("settings_store", "0022_discount_id_keep_days")]

    operations = [migrations.RunPython(seed, reverse_code=remove)]

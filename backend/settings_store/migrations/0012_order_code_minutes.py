# C3: every order is confirmed with an SMS code. order_code_minutes replaces
# unusual_confirm_minutes and keeps its value; the unusual rules only flag.
from django.db import migrations

DEFAULT = 5


def forward(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    settings = Setting.objects.using(schema_editor.connection.alias)
    old = settings.filter(key="unusual_confirm_minutes").first()
    settings.update_or_create(
        key="order_code_minutes", defaults={"value": old.value if old else DEFAULT}
    )
    settings.filter(key="unusual_confirm_minutes").delete()


def backward(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    settings = Setting.objects.using(schema_editor.connection.alias)
    new = settings.filter(key="order_code_minutes").first()
    settings.update_or_create(
        key="unusual_confirm_minutes", defaults={"value": new.value if new else 10}
    )
    settings.filter(key="order_code_minutes").delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0011_delivery_max_km")]

    operations = [migrations.RunPython(forward, reverse_code=backward)]

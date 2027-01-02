# Sign-in limits (S1-10.1). Placeholder values, changed through admin settings.
from django.db import migrations

SIGN_IN_SETTINGS = {
    "otp_max_attempts": 5,
    "otp_block_minutes": 15,
    "otp_resend_seconds": 60,
}


def seed_sign_in_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    database = schema_editor.connection.alias
    Setting.objects.using(database).bulk_create(
        [Setting(key=key, value=value) for key, value in SIGN_IN_SETTINGS.items()]
    )


def remove_sign_in_settings(apps, schema_editor):
    Setting = apps.get_model("settings_store", "Setting")
    Setting.objects.using(schema_editor.connection.alias).filter(
        key__in=SIGN_IN_SETTINGS
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("settings_store", "0002_sms_settings")]

    operations = [
        migrations.RunPython(
            seed_sign_in_settings, reverse_code=remove_sign_in_settings
        )
    ]

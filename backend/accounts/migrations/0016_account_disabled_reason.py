from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0015_admin_invite")]

    operations = [
        migrations.AddField(
            model_name="account",
            name="disabled_reason",
            field=models.CharField(blank=True, default="", max_length=300),
        ),
    ]

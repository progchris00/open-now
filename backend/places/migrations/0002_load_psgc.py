# UI15-2: load the bundled PSGC places (about 42,000 barangays).
from django.db import migrations


def load(apps, schema_editor):
    from places.loader import load as run

    run(apps)


class Migration(migrations.Migration):
    dependencies = [("places", "0001_initial")]
    operations = [migrations.RunPython(load, migrations.RunPython.noop)]

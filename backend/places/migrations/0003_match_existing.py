# UI15-2: link existing areas, shops, riders, orders and addresses to PSGC
# places where exactly one barangay fits (see places.matching).
from django.db import migrations


def match(apps, schema_editor):
    from places.matching import match_areas, match_rows

    match_areas(apps)
    match_rows(apps)


class Migration(migrations.Migration):
    dependencies = [
        ("places", "0002_load_psgc"),
        ("catalog", "0019_area_cities_area_province_place_shop_place"),
        ("accounts", "0012_address_place"),
        ("orders", "0018_order_place"),
        ("riders", "0009_rider_place"),
    ]
    operations = [migrations.RunPython(match, migrations.RunPython.noop)]

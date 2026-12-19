"""Seed the five pilot areas (plan section 19) and the shop categories."""

from django.contrib.gis.geos import Point
from django.db import migrations

# (name, province, longitude, latitude) of each town center.
PILOT_AREAS = [
    ("San Jose de Buenavista", "Antique", 121.9431, 10.7447),
    ("Kalibo", "Aklan", 122.3649, 11.7065),
    ("Roxas City", "Capiz", 122.7511, 11.5853),
    ("Cavinte", "Laguna", 121.5060, 14.2486),
    ("Pakil", "Laguna", 121.4797, 14.3803),
]

# (slug, name, kind). Service businesses take inquiries only in Phase 1.
CATEGORIES = [
    ("food", "Food", "delivery"),
    ("groceries", "Groceries", "delivery"),
    ("retail", "Retail", "delivery"),
    ("local-goods", "Local goods", "delivery"),
    ("services", "Services", "service"),
]


def seed(apps, schema_editor):
    Area = apps.get_model("catalog", "Area")
    Category = apps.get_model("catalog", "Category")
    for name, province, lng, lat in PILOT_AREAS:
        Area.objects.get_or_create(
            name=name,
            defaults={"province": province, "center": Point(lng, lat, srid=4326)},
        )
    for position, (slug, name, kind) in enumerate(CATEGORIES):
        Category.objects.get_or_create(
            slug=slug, defaults={"name": name, "kind": kind, "position": position}
        )


def unseed(apps, schema_editor):
    apps.get_model("catalog", "Area").objects.filter(
        name__in=[a[0] for a in PILOT_AREAS], shops__isnull=True
    ).delete()
    apps.get_model("catalog", "Category").objects.filter(
        slug__in=[c[0] for c in CATEGORIES], shops__isnull=True
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("catalog", "0001_initial")]

    operations = [migrations.RunPython(seed, reverse_code=unseed)]

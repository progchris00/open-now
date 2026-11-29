"""Shared fixtures for the catalog tests (S1-09 onwards).

The tests run against the development database inside a transaction that is
rolled back, with the settings cache cleared around it, like the other apps.
"""

from __future__ import annotations

import os
import sys
from datetime import time
from pathlib import Path
from uuid import uuid4

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]

SAMPLE_SETTINGS = {
    "delivery_base_fee": 39,
    "delivery_per_km": 10,
}


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.test_settings"

    import django

    django.setup()


@pytest.fixture(scope="session", autouse=True)
def migrated_database() -> None:
    configure_django()

    from django.core.management import call_command

    call_command("migrate", interactive=False, verbosity=0)


@pytest.fixture
def rollback(migrated_database):
    from django.db import transaction

    from settings_store.cache import invalidate_settings_cache

    invalidate_settings_cache()
    with transaction.atomic():
        yield
        transaction.set_rollback(True)
    invalidate_settings_cache()


@pytest.fixture
def set_settings(rollback):
    from settings_store.cache import invalidate_settings_cache
    from settings_store.models import Setting

    def apply(**values: object) -> None:
        for key, value in values.items():
            updated = Setting.objects.filter(key=key).update(value=value)
            assert updated == 1, f"Setting {key!r} is not seeded"
        invalidate_settings_cache()

    apply(**SAMPLE_SETTINGS)
    return apply


@pytest.fixture
def api():
    from rest_framework.test import APIClient

    def client(user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user=user)
        return c

    return client


def make_user(role: str):
    from django.contrib.auth import get_user_model

    from accounts.models import Account

    user = get_user_model().objects.create_user(username=f"cat-{uuid4().hex}")
    Account.objects.create(user=user, role=role, mobile="+639" + str(uuid4().int)[:9])
    return user


@pytest.fixture
def area(set_settings):
    """A fresh pilot area, so tests never see each other's shops."""
    from django.contrib.gis.geos import Point

    from catalog.models import Area

    return Area.objects.create(
        name=f"Test town {uuid4().hex[:6]}",
        province="Antique",
        center=Point(121.9431, 10.7447, srid=4326),
    )


@pytest.fixture
def food(set_settings):
    from catalog.models import Category

    category, _ = Category.objects.get_or_create(
        slug="food", defaults={"name": "Food", "kind": Category.Kind.DELIVERY}
    )
    return category


ALL_DAY = (time(0, 0), time(23, 59, 59))


def make_shop(area, category, *, name=None, hours=ALL_DAY, status="approved", **extra):
    """An approved shop 1 km east of the area center, open `hours` every day."""
    from django.contrib.gis.geos import Point

    from catalog.models import Shop, StoreHours

    owner = make_user("merchant")
    center = area.center
    shop = Shop.objects.create(
        owner=owner,
        name=name or f"Shop {uuid4().hex[:6]}",
        category=category,
        area=area,
        barangay="Poblacion",
        street="Rizal St.",
        landmark="Near the plaza",
        location=Point(center.x + 0.00915, center.y, srid=4326),
        status=status,
        **extra,
    )
    for day in range(7):
        if hours is None:
            StoreHours.objects.create(shop=shop, day=day, closed=True)
        else:
            StoreHours.objects.create(
                shop=shop, day=day, opens=hours[0], closes=hours[1]
            )
    return shop

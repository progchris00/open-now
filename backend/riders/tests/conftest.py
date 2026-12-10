"""Shared fixtures for the riders tests (S3-07 onwards).

The tests run against the development database inside a transaction that is
rolled back, with the settings cache cleared around it, like the other apps.
"""

from __future__ import annotations

import os
import sys
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest

from catalog.tests.factories import (  # noqa: F401  (re-exported)
    ALL_DAY,
    food_category,
    make_area,
    make_product,
    make_shop,
    make_user,
)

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


@pytest.fixture
def area(set_settings):
    """A fresh pilot area, so tests never see each other's shops."""
    return make_area()


@pytest.fixture
def food(set_settings):
    return food_category()


@pytest.fixture
def flow(api, area, food, set_settings):
    """A Ready order of the sample amounts, taken by a rider with 1,000."""
    from django.contrib.gis.geos import Point

    from orders.models import Order
    from orders.services import CartLine, place_order
    from orders.transitions import transition
    from riders.dispatch import assign_rider
    from riders.models import Rider

    set_settings(service_fee_per_order=5, delivery_base_fee=59, delivery_per_km=0)
    shop = make_shop(area, food)
    product = make_product(shop, "Adobo", "535.00")
    order, _ = place_order(
        customer=make_user("customer"),
        lines=[CartLine(product_id=product.pk, quantity=1)],
        distance_km=Decimal("0"),
        bill=Decimal("1000.00"),
        payment_method="cod",
        idempotency_key=uuid4().hex,
    )
    # C3: the customer confirmed with the SMS code.
    from orders.codes import mark_confirmed

    order = mark_confirmed(order.pk)
    for status in ("accepted", "preparing", "ready"):
        transition(order_id=order.pk, to=status, by=shop.owner)
    rider = Rider.objects.create(
        user=make_user("rider"),
        area=area,
        status="approved",
        online=True,
        cash_on_hand=Decimal("1000.00"),
        location=Point(area.center.x, area.center.y, srid=4326),
    )
    assign_rider(order.pk, rider, by=make_user("admin"))
    order = Order.objects.get(pk=order.pk)
    assert order.total == Decimal("599.00")
    return {"order": order, "rider": rider, "shop": shop, "api": api}


def take_pickup_photo(flow) -> None:
    """R2: the rider's proof-of-pickup photo, taken right after the shop
    confirms the cash (test_pickup_photo.py tests the upload itself)."""
    from django.core.files.base import ContentFile

    from riders.models import PickupPhoto

    photo = PickupPhoto(order=flow["order"], rider=flow["rider"])
    photo.image.save(f"order-{flow['order'].pk}.jpg", ContentFile(b"photo"), save=True)
    # UI11-3: and the photo at the door, so Delivered is allowed later.
    from riders.models import DeliveryPhoto

    door = DeliveryPhoto(order=flow["order"], rider=flow["rider"])
    door.image.save(f"order-{flow['order'].pk}.jpg", ContentFile(b"photo"), save=True)

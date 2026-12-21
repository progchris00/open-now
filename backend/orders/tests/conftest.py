"""Shared fixtures for the order placement tests (S2-12.1).

The tests run against the development database, like the audit and settings
tests: every test runs inside a transaction that is rolled back, and the
settings cache is cleared before and after so no test value leaks out.
"""

from __future__ import annotations

import os
import sys
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]

# The settings the sample order is worked out with:
# 535 items + (39 + 10/km x 2 km) delivery + 5 fee = 599.
SAMPLE_SETTINGS = {
    "online_payment_enabled": True,
    "service_fee_per_order": 5,
    "delivery_base_fee": 39,
    "delivery_per_km": 10,
    "accept_minutes": 5,
    # T2: these tests are about money, not the cash limit (test_large_orders.py).
    "cod_cap_basic": 100_000_000,
    "cod_cap_silver": 100_000_000,
    "cod_cap_gold": 100_000_000,
    "cod_cap_diamond": 100_000_000,
}
SAMPLE_DISTANCE_KM = "2"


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
    """Run the test in a transaction that is rolled back afterwards."""
    from django.db import transaction

    from settings_store.cache import invalidate_settings_cache

    invalidate_settings_cache()
    with transaction.atomic():
        yield
        transaction.set_rollback(True)
    invalidate_settings_cache()


@pytest.fixture
def new_orders(rollback):
    """How many orders this test created.

    The development database can already hold real orders, so tests count
    from where they started instead of assuming the table is empty.
    """
    from orders.models import Order

    start = Order.objects.count()
    return lambda: Order.objects.count() - start


@pytest.fixture
def set_settings(rollback):
    """Change admin settings for this test only. Starts from SAMPLE_SETTINGS."""
    from settings_store.cache import invalidate_settings_cache
    from settings_store.models import Setting

    def apply(**values: object) -> None:
        for key, value in values.items():
            updated = Setting.objects.filter(key=key).update(value=value)
            assert updated == 1, f"Setting {key!r} is not seeded"
        invalidate_settings_cache()

    apply(**SAMPLE_SETTINGS)
    return apply


def make_customer():
    from django.contrib.auth import get_user_model

    return get_user_model().objects.create_user(username=f"order-test-{uuid4().hex}")


@pytest.fixture
def shop(set_settings):
    """The sample shop: approved and open all day."""
    from catalog.tests.factories import make_shop

    return make_shop(name="Sample shop")


@pytest.fixture
def other_shop(set_settings):
    from catalog.tests.factories import make_shop

    return make_shop(name="Other shop")


@pytest.fixture
def customer(set_settings):
    return make_customer()


@pytest.fixture
def menu(shop):
    """Two products from one shop: 250 x 1 + 95 x 3 = 535 of items."""
    from catalog.tests.factories import make_product

    return {
        "adobo": make_product(shop, "Chicken adobo", "250.00"),
        "rice": make_product(shop, "Garlic rice", "95.00"),
    }


@pytest.fixture
def sample_order(customer, menu):
    """The workflow's sample order: 535 items, 59 delivery, 5 fee, 1000 bill.

    These are place_order's arguments, without the idempotency key.
    """
    from orders.services import CartLine

    return {
        "customer": customer,
        "lines": [
            CartLine(product_id=menu["adobo"].pk, quantity=1),
            CartLine(product_id=menu["rice"].pk, quantity=3),
        ],
        "distance_km": Decimal(SAMPLE_DISTANCE_KM),
        "bill": Decimal("1000.00"),
        "payment_method": "cod",
    }


@pytest.fixture
def place(sample_order):
    """Place the sample order, changed by any keyword given. Returns
    (order, created). A fresh idempotency key is used unless one is given.
    The order is confirmed (as if the SMS code was typed) unless
    confirmed=False."""
    from orders.services import place_order

    def call(confirmed=True, **overrides):
        order, created = place_order(
            **{**sample_order, "idempotency_key": uuid4().hex, **overrides}
        )
        if confirmed and created:
            # C3: the customer typed the SMS code (test_order_code.py tests
            # the code itself); confirmed=False keeps the order waiting.
            from orders.codes import mark_confirmed

            order = mark_confirmed(order.pk)
        return order, created

    return call


# --- Merchant side (S2-15.1) --------------------------------------------------


@pytest.fixture
def merchant(shop):
    """The owner of the sample shop."""
    return shop.owner


@pytest.fixture
def other_merchant(other_shop):
    return other_shop.owner


@pytest.fixture
def new_order(place):
    """The sample order, placed and still New, from the sample shop."""
    order, _ = place()
    return order


@pytest.fixture
def api():
    """An APIClient logged in as the given user (or anonymous for None)."""
    from rest_framework.test import APIClient

    def client(user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user=user)
        return c

    return client


@pytest.fixture
def sent_sms(monkeypatch):
    """P1: capture the texts the accounts app queues instead of sending them."""
    sent: list[dict] = []

    from accounts import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent

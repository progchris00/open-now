"""The e2e_seed command (S4-13.1) makes the sample world and never runs in
production."""

from __future__ import annotations

import json
import os
import sys
from decimal import Decimal
from io import StringIO
from pathlib import Path
from uuid import uuid4

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def db():
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.test_settings")
    import django

    django.setup()
    from django.core.management import call_command
    from django.db import transaction

    call_command("migrate", interactive=False, verbosity=0)
    with transaction.atomic():
        yield
        transaction.set_rollback(True)


def test_seed_makes_the_sample_world(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    from catalog.models import Shop
    from catalog.services import orderable_shop
    from orders.services import delivery_km
    from riders.models import Rider

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_seed", stdout=out)
    data = json.loads(out.getvalue().strip().splitlines()[-1])

    shop = Shop.objects.get(pk=data["shop_id"])
    assert orderable_shop(shop)
    assert delivery_km(shop, None) == 2
    assert sorted(shop.products.values_list("name", "price")) == [
        ("Chicken adobo", 250),
        ("Garlic rice", 95),
    ]
    rider = Rider.objects.order_by("-pk").first()
    assert rider.online and rider.user.account.mobile.startswith("+63999")
    assert rider.cash_on_hand == 1000
    assert set(data["sessions"]) == {"customer", "merchant", "rider", "admin"}


def test_seed_refuses_outside_test_setups(db, monkeypatch) -> None:
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    monkeypatch.delenv("E2E_SEED_ALLOWED", raising=False)
    with override_settings(DEBUG=False), pytest.raises(CommandError):
        call_command("e2e_seed", stdout=StringIO())


def test_parallel_runs_keep_their_riders(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    from riders.models import Rider

    before = Rider.objects.order_by("-pk").values_list("pk", flat=True).first() or 0
    with override_settings(DEBUG=True):
        call_command("e2e_seed", stdout=StringIO())
        call_command("e2e_seed", stdout=StringIO())

    mine = Rider.objects.filter(pk__gt=before)
    assert mine.count() == 2
    assert all(rider.online for rider in mine)


def test_many_customers_for_the_load_test(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_seed", "--customers", "3", stdout=out)
    data = json.loads(out.getvalue().strip().splitlines()[-1])

    assert len(set(data["customer_sessions"])) == 3
    assert len(data["product_ids"]) == 2
    assert data["area_id"]


def test_order_code_for_test_orders_only(db, monkeypatch) -> None:
    """C3: e2e_order_code sends a test order a new code and prints it; the
    real confirm endpoint accepts it. Real customers' orders are refused."""
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    from catalog.tests.factories import make_product, make_shop, make_user
    from orders import codes
    from orders.codes import confirm_with_code
    from orders.services import CartLine, place_order

    monkeypatch.setattr(codes, "queue_sms", lambda **kwargs: None)
    shop = make_shop()
    product = make_product(shop, "Adobo", "100.00")

    def order_for(user):
        order, _ = place_order(
            customer=user,
            lines=[CartLine(product_id=product.pk, quantity=1)],
            distance_km=Decimal("1"),
            bill=Decimal("500.00"),
            payment_method="cod",
            idempotency_key=uuid4().hex,
        )
        return order

    tester = make_user("customer")
    tester.account.mobile = "+639990001234"
    tester.account.save(update_fields=["mobile"])
    test_order = order_for(tester)
    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_order_code", test_order.pk, stdout=out)
    code = out.getvalue().strip()
    assert confirm_with_code(test_order.pk, tester, code).confirmed_at is not None

    real = make_user("customer")
    real.account.mobile = "+639171234567"
    real.account.save(update_fields=["mobile"])
    real_order = order_for(real)
    with override_settings(DEBUG=True), pytest.raises(CommandError):
        call_command("e2e_order_code", real_order.pk, stdout=StringIO())

    monkeypatch.delenv("E2E_SEED_ALLOWED", raising=False)
    with override_settings(DEBUG=False), pytest.raises(CommandError):
        call_command("e2e_order_code", test_order.pk, stdout=StringIO())

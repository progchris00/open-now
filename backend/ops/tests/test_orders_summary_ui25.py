"""UI25-3: the Orders tiles (today in Manila, and what's open now)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_ops import make_order

URL = "/api/admin/orders/summary"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_today_and_now(api, admin, set_settings) -> None:
    from orders.models import Order

    shop = make_shop(name="Lola's Kitchen")
    make_order(shop, status="delivered")
    make_order(shop, status="delivered")
    make_order(shop, status="cancelled")
    make_order(shop, status="accepted")
    make_order(shop, status="ready", needs_dispatch=True)
    old = make_order(shop, status="delivered")
    Order.objects.filter(pk=old.pk).update(
        created_at=timezone.now() - timedelta(days=7)
    )
    body = api(admin).get(URL).json()
    assert body["orders_today"] == 5
    assert body["delivered_today"] == 2
    assert body["ended_today"] == 1
    assert body["needs_rider"] == 1
    assert body["in_progress"] >= 2
    assert body["same_day_last_week"] == 1


def test_admins_only(api, set_settings) -> None:
    assert api(make_user("customer")).get(URL).status_code == 403

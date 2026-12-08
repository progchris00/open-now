"""UI5-3: today against the same stretch of last week, for the dashboard."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_stats_today_vs_last_week(api, admin, area, food) -> None:
    from catalog.hours import local_now
    from orders.models import Order, OrderStatusHistory
    from riders.models import Rider

    shop = make_shop(area, food, name="Kape")
    other = make_shop(area, food, name="Inasal")
    done = make_order(shop, status="delivered")
    OrderStatusHistory.objects.create(order=done, status="delivered")
    make_order(shop, status="cancelled")
    make_order(other)
    old = make_order(shop, status="delivered")
    now = local_now()
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    # Halfway through today's stretch, a week ago: inside last week's window.
    Order.objects.filter(pk=old.pk).update(
        created_at=now - timedelta(days=7) - (now - midnight) / 2
    )
    Rider.objects.create(
        user=make_user("rider"),
        area=area,
        status="approved",
        online=True,
        cash_on_hand=Decimal("300.00"),
    )

    body = api(admin).get("/api/admin/stats").json()
    assert body["orders"] >= 3 and body["orders_last_week"] >= 1
    assert Decimal(body["sales"]) >= Decimal("145.00")
    assert body["cancelled_share"] is not None
    assert body["delivery_minutes"] is not None
    assert len(body["per_hour"]) == 24 and sum(body["per_hour"]) == body["orders"]
    assert body["per_hour"][now.hour] >= 3
    names = [s["name"] for s in body["top_shops"]]
    assert names.index("Kape") < names.index("Inasal")
    assert Decimal(body["cash_with_riders"]) >= Decimal("300.00")


def test_stats_admin_only(api) -> None:
    assert api(make_user("customer")).get("/api/admin/stats").status_code == 403

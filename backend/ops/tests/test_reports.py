"""Cash and delivery reports (S4-09.1; plan section 3).

GET /api/admin/reports?start=&end=&area= gives the four pilot measures for
orders placed in the period:
- acceptance: average minutes New -> Accepted and the share accepted within
  accept_minutes
- preparation: average minutes Accepted -> Ready
- delivery: average minutes Ready -> Delivered and failed deliveries
- cash: delivered orders with both a pickup payment and a collection, and
  open cash problems
plus counts by status. Admins only.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from decimal import Decimal
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_shop, make_user

MANILA = ZoneInfo("Asia/Manila")
START = datetime(2026, 11, 20, 10, 0, tzinfo=MANILA)


def order_with_history(shop, steps: list[tuple[str, int]], status: str, *, cash=()):
    """steps: (status, minutes after START)."""
    from cash.models import CashRecord
    from orders.models import Order, OrderStatusHistory

    order = Order.objects.create(
        customer=make_user("customer"),
        shop=shop,
        status=status,
        items_total=Decimal("100.00"),
        delivery_fee=Decimal("40.00"),
        service_fee=Decimal("5.00"),
        discount=Decimal("0"),
        total=Decimal("145.00"),
        bill=Decimal("200.00"),
        change=Decimal("55.00"),
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )
    Order.objects.filter(pk=order.pk).update(created_at=START)
    for step, minutes in steps:
        row = OrderStatusHistory.objects.create(order=order, status=step)
        OrderStatusHistory.objects.filter(pk=row.pk).update(
            changed_at=START + timedelta(minutes=minutes)
        )
    for kind in cash:
        CashRecord.objects.create(
            order=order,
            type=kind,
            amount=Decimal("105.00"),
            from_party="rider",
            to_party="shop",
        )
    return order


@pytest.fixture
def shop(area, food, set_settings):
    set_settings(accept_minutes=5)
    return make_shop(area, food)


def report(api, area, **params):
    query = {"start": "2026-11-20", "end": "2026-11-20", "area": area.pk, **params}
    url = "/api/admin/reports?" + "&".join(f"{k}={v}" for k, v in query.items())
    return api(make_user("admin")).get(url)


def test_the_four_measures(api, area, shop) -> None:
    order_with_history(
        shop,
        [
            ("new", 0),
            ("accepted", 2),
            ("preparing", 3),
            ("ready", 12),
            ("with_rider", 15),
            ("delivered", 32),
        ],
        "delivered",
        cash=("shop_payout", "customer_payment"),
    )
    order_with_history(
        shop,
        [
            ("new", 0),
            ("accepted", 8),
            ("preparing", 9),
            ("ready", 20),
            ("with_rider", 21),
            ("failed", 40),
        ],
        "failed",
    )
    order_with_history(shop, [("new", 0)], "new")

    response = report(api, area)

    assert response.status_code == 200, response.content
    body = response.json()
    assert body["orders"] == 3
    assert body["acceptance"]["average_minutes"] == 5.0
    assert body["acceptance"]["share_in_time"] == 0.5
    assert body["preparation"]["average_minutes"] == 11.0
    assert body["delivery"]["average_minutes"] == 20.0
    assert body["delivery"]["failed"] == 1
    assert body["cash"]["delivered_with_matching_cash"] == 1
    assert body["by_status"]["delivered"] == 1


def test_period_and_area_filter(api, area, shop, food) -> None:
    from catalog.tests.factories import make_area

    elsewhere = make_shop(make_area(), food)
    order_with_history(elsewhere, [("new", 0)], "new")

    assert report(api, area).json()["orders"] == 0
    assert report(api, area, start="2026-11-21", end="2026-11-21").json()["orders"] == 0


def test_empty_period_has_no_averages(api, area, shop) -> None:
    body = report(api, area).json()

    assert body["orders"] == 0
    assert body["acceptance"]["average_minutes"] is None
    assert body["acceptance"]["share_in_time"] is None


def test_dates_are_required_in_order(api, area, shop) -> None:
    assert report(api, area, start="2026-11-21", end="2026-11-20").status_code == 400


def test_admins_only(api, set_settings) -> None:
    assert (
        api(make_user("merchant"))
        .get(f"/api/admin/reports?start={date(2026, 11, 1)}&end={date(2026, 11, 30)}")
        .status_code
        == 403
    )

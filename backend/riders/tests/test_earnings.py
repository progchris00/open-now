"""Rider earnings (R3).

GET /api/rider/earnings?from=&to= (the rider's own data only): today, this
week and this month (deliveries, delivery fees earned, return fees), cash on
hand now, and the delivered orders in the range (date, shop, fee). Dates
are Manila days; the range defaults to this month.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from .conftest import make_user

URL = "/api/rider/earnings"


def deliver(flow) -> None:
    from orders.models import Order

    Order.objects.filter(pk=flow["order"].pk).update(status=Order.Status.DELIVERED)


def test_sums_for_today_week_and_month(api, flow) -> None:
    deliver(flow)
    rider = flow["rider"]

    body = api(rider.user).get(URL).json()

    for period in ("today", "week", "month"):
        assert body[period]["deliveries"] == 1
        assert body[period]["fees"] == "59.00"
        assert body[period]["return_fees"] == "0.00"
    assert body["cash_on_hand"] == f"{rider.cash_on_hand:.2f}"
    assert body["orders"][0]["id"] == flow["order"].pk
    assert body["orders"][0]["shop_name"] == flow["shop"].name
    assert body["orders"][0]["fee"] == "59.00"


def test_older_orders_count_only_in_their_period(api, flow) -> None:
    from orders.models import Order

    deliver(flow)
    Order.objects.filter(pk=flow["order"].pk).update(
        created_at=timezone.now() - timedelta(days=40)
    )

    body = api(flow["rider"].user).get(URL).json()

    assert body["today"]["deliveries"] == 0
    assert body["month"]["deliveries"] == 0


def test_return_fees_are_counted(api, flow) -> None:
    from cash.models import CashRecord
    from cash.services import record_cash

    deliver(flow)
    record_cash(
        order=flow["order"],
        type=CashRecord.Type.RETURN_FEE,
        amount=Decimal("20.00"),
        from_party=CashRecord.Party.SHOP,
        to_party=CashRecord.Party.RIDER,
        created_by=None,
    )

    body = api(flow["rider"].user).get(URL).json()

    assert body["today"]["return_fees"] == "20.00"


def test_only_the_riders_own_orders(api, flow) -> None:
    from riders.models import Rider

    deliver(flow)
    other = make_user("rider")
    Rider.objects.create(user=other, area=flow["rider"].area, status="approved")

    body = api(other).get(URL).json()

    assert body["today"]["deliveries"] == 0
    assert body["orders"] == []
    assert api(make_user("customer")).get(URL).status_code == 403


@pytest.mark.parametrize("query", [{"from": "2026-12-10", "to": "2026-12-01"}])
def test_bad_ranges_are_400(api, flow, query) -> None:
    assert api(flow["rider"].user).get(URL, query).status_code == 400


def test_ui84_days_of_this_week_monday_first(api, flow) -> None:
    """UI84-5: the Wallet week chart: one entry per Manila day, Monday to Sunday."""
    from catalog.hours import local_now

    deliver(flow)
    body = api(flow["rider"].user).get(URL).json()

    today = local_now().date()
    monday = today - timedelta(days=today.weekday())
    assert [day["date"] for day in body["days"]] == [
        (monday + timedelta(days=i)).isoformat() for i in range(7)
    ]
    todays = next(day for day in body["days"] if day["date"] == today.isoformat())
    assert todays == {"date": today.isoformat(), "deliveries": 1, "fees": "59.00"}
    others = [day for day in body["days"] if day["date"] != today.isoformat()]
    assert all(day["deliveries"] == 0 and day["fees"] == "0.00" for day in others)


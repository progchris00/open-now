"""AD3: monthly bills with each shop's income.

- GET /api/admin/bills/income?month=YYYY-MM-01 (default: last full month):
  one row per shop with orders delivered that month: income (items total
  after discounts, without delivery and service fees), discounts, online
  vs cash income, Openow fees owed, the bill's status (open, paid, overdue)
  and due date; a totals row; so_far when the month is still running.
  Failed, cancelled and rejected orders never count.
- ?export=csv gives the same rows as CSV.
- GET /api/admin/bills/income/{shop_id}/orders?month=: that month's orders.
- Admins only.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from .conftest import make_shop, make_user
from .test_bills import at, delivered_order

URL = "/api/admin/bills/income"
NOV = "2026-11-01"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_income_per_shop(api, admin, area, food) -> None:
    from billing.models import MonthlyBill
    from orders.models import Order

    lola = make_shop(area, food, name="Lola's Kitchen")
    delivered_order(lola, at(3))
    discounted = delivered_order(lola, at(10))
    Order.objects.filter(pk=discounted.pk).update(
        discount=Decimal("20.00"),
        total=Decimal("125.00"),
        change=Decimal("75.00"),
        payment_method="online",
    )
    failed = delivered_order(lola, at(12))
    Order.objects.filter(pk=failed.pk).update(status="failed")
    delivered_order(lola, at(2, month=12))  # next month
    MonthlyBill.objects.create(
        shop=lola,
        month=date(2026, 11, 1),
        subscription=Decimal("299"),
        delivered_orders=2,
        fees=Decimal("10"),
        total=Decimal("309"),
        due_date=date(2026, 12, 7),
    )

    data = api(admin).get(URL, {"month": NOV}).json()
    assert data["so_far"] is False
    row = next(r for r in data["rows"] if r["shop_name"] == "Lola's Kitchen")
    assert row["delivered_orders"] == 2
    assert row["income"] == "180.00"
    assert row["discounts"] == "20.00"
    assert (row["online_income"], row["cash_income"]) == ("80.00", "100.00")
    assert row["fees_owed"] == "309.00"
    assert row["bill_status"] in ("open", "overdue")
    assert row["due_date"] == "2026-12-07"
    assert data["totals"]["income"] == "180.00"


def test_csv_export(api, admin, area, food) -> None:
    delivered_order(make_shop(area, food, name="Kape Tayo"), at(5))
    reply = api(admin).get(URL, {"month": NOV, "export": "csv"})
    assert reply["Content-Type"].startswith("text/csv")
    lines = reply.content.decode().splitlines()
    assert lines[0].startswith(
        "Shop,Delivered orders,Income,Discounts,Online,Cash,"
        "Fees owed,Bill status,Due date"
    )
    assert any(line.startswith("Kape Tayo,1,100.00") for line in lines)


def test_orders_of_a_shop(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    order = delivered_order(shop, at(5))
    rows = api(admin).get(f"{URL}/{shop.pk}/orders", {"month": NOV}).json()
    assert [(r["id"], r["items_total"], r["service_fee"]) for r in rows] == [
        (order.pk, "100.00", "5.00")
    ]


def test_the_current_month_is_so_far(api, admin) -> None:
    from catalog.hours import local_now

    month = local_now().date().replace(day=1).isoformat()
    assert api(admin).get(URL, {"month": month}).json()["so_far"] is True


def test_admins_only(api, area, food) -> None:
    merchant = make_user("merchant")
    assert api(merchant).get(URL).status_code == 403

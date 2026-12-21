"""UI22-2: the month's bill totals for the Monthly bills tiles (server-side)."""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from .conftest import make_shop, make_user
from .test_bills import at, delivered_order
from .test_income import NOV, URL


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def bill(shop, total, due, status="open"):
    from billing.models import MonthlyBill

    return MonthlyBill.objects.create(
        shop=shop,
        month=date(2026, 11, 1),
        subscription=Decimal(total),
        delivered_orders=1,
        fees=Decimal("0"),
        total=Decimal(total),
        due_date=due,
        status=status,
    )


def test_bill_totals(api, admin, area, food) -> None:
    from billing.models import BillPayment

    a = make_shop(area, food, name="A UI22")
    b = make_shop(area, food, name="B UI22")
    c = make_shop(area, food, name="C UI22")
    for shop in (a, b, c):
        delivered_order(shop, at(5))
    late = bill(a, "300", date(2026, 12, 1))  # due before today → overdue
    bill(b, "200", date(2999, 1, 1))  # still open
    paid = bill(c, "100", date(2026, 12, 7), status="paid")
    BillPayment.objects.create(
        bill=paid,
        amount=Decimal("100"),
        receipt_number="R1",
        coordinator="X",
        recorded_by=admin,
    )
    BillPayment.objects.create(
        bill=late,
        amount=Decimal("50"),
        receipt_number="R2",
        coordinator="X",
        recorded_by=admin,
    )

    totals = api(admin).get(URL, {"month": NOV}).json()["totals"]
    assert totals["billed"] == "600.00"
    assert totals["collected"] == "150.00"
    assert totals["still_open"] == "450.00"  # 250 overdue + 200 open
    assert totals["shops_billed"] == 3
    assert (totals["overdue_count"], totals["open_count"], totals["paid_count"]) == (
        1,
        1,
        1,
    )

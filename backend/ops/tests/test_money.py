"""AD2: the admin's daily money check ("Cash & payments").

- GET /api/admin/money/payments: online payments that need an admin:
  awaiting the shop past their deadline, disputed ("not received"), and
  refunds due. 50 a page (?page=).
- GET /api/admin/money/returns: failed deliveries the shop hasn't taken
  back yet, with the return fee recorded.
- GET /api/admin/money/totals?date=YYYY-MM-DD: the day's cash records added
  up on the server. A report only: Openow holds no customer money.
- Admins only.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_ops import make_order

URL = "/api/admin/money"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


@pytest.fixture
def shop(set_settings):
    return make_shop(name="Lola's Kitchen")


def record(order, type_, amount, from_party, to_party):
    from cash.models import CashRecord

    return CashRecord.objects.create(
        order=order,
        type=type_,
        amount=Decimal(amount),
        from_party=from_party,
        to_party=to_party,
    )


def test_payments_needing_an_admin(api, admin, shop) -> None:
    now = timezone.now()
    late = make_order(
        shop,
        status="new",
        payment_method="online",
        payment_status="awaiting_confirmation",
        payment_due_at=now - timedelta(minutes=5),
    )
    make_order(
        shop,
        status="new",
        payment_method="online",
        payment_status="awaiting_confirmation",
        payment_due_at=now + timedelta(minutes=5),
    )
    disputed = make_order(
        shop, status="new", payment_method="online", payment_status="disputed"
    )
    refund = make_order(
        shop, status="cancelled", payment_method="online", payment_status="refund_due"
    )
    make_order(shop, status="delivered", payment_method="online", payment_status="paid")

    rows = api(admin).get(f"{URL}/payments").json()
    ids = {row["id"]: row["problem"] for row in rows["results"]}
    assert ids == {
        late.pk: "late_check",
        disputed.pk: "not_received",
        refund.pk: "refund_due",
    }
    assert rows["results"][0]["shop_name"] == "Lola's Kitchen"


def test_payments_are_paged_by_fifty(api, admin, shop) -> None:
    for _ in range(51):
        make_order(
            shop, status="new", payment_method="online", payment_status="disputed"
        )
    first = api(admin).get(f"{URL}/payments").json()
    assert len(first["results"]) == 50 and first["next_page"] == 2
    second = api(admin).get(f"{URL}/payments", {"page": 2}).json()
    assert len(second["results"]) == 1 and second["next_page"] is None


def test_returns_waiting(api, admin, shop) -> None:
    waiting = make_order(shop, status="failed")
    record(waiting, "return_fee", "30.00", "shop", "rider")
    make_order(shop, status="failed", returned_at=timezone.now())
    rows = api(admin).get(f"{URL}/returns").json()["results"]
    assert [(row["id"], row["return_fee"]) for row in rows] == [(waiting.pk, "30.00")]


def test_totals_equal_the_records(api, admin, shop) -> None:
    order = make_order(shop, status="delivered")
    record(order, "customer_payment", "200.00", "customer", "rider")
    record(order, "change", "55.00", "rider", "customer")
    record(order, "shop_payout", "100.00", "rider", "shop")
    record(order, "delivery_payment", "40.00", "customer", "rider")
    other = make_order(make_shop(), status="failed")
    record(other, "return_fee", "30.00", "shop", "rider")

    today = timezone.localdate().isoformat()
    data = api(admin).get(f"{URL}/totals", {"date": today}).json()
    assert data["cash_collected"] == "145.00"
    assert data["paid_to_shops"] == "100.00"
    assert data["delivery_fees"] == "40.00"
    assert data["return_fees"] == "30.00"
    assert data["openow_fees"] == "5.00"
    assert data["delivered_orders"] == 1
    yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
    assert (
        api(admin).get(f"{URL}/totals", {"date": yesterday}).json()["cash_collected"]
        == "0.00"
    )


def test_admins_only(api, shop) -> None:
    merchant = make_user("merchant")
    for path in ("payments", "returns", "totals"):
        assert api(merchant).get(f"{URL}/{path}").status_code == 403

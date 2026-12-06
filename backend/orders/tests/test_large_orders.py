"""T2: large and fake order protection.

- Cash on delivery up to a limit per tier (cod_cap_basic ... cod_cap_diamond),
  lowered by the shop's own max_cod_total / online_required_above (within
  admin bounds).
- Above it: pay online in full, or a down payment (downpayment_percent) to
  the shop's QR and the rest in cash. No QR: refused with a clear reason.
- Product.max_per_order caps the quantity of one item.
- GET /api/me/cod-limit?shop_id= tells the customer before checkout.
- GET /api/admin/reports/refusals: refused/cancelled per customer, shop, area.
"""

from __future__ import annotations

from decimal import Decimal

import pytest


def approved_qr(shop):
    from orders.tests.test_online_payment import approved_qr as make

    return make(shop)


def refused_order():
    from orders.services import PlacementError

    return pytest.raises(PlacementError)


@pytest.fixture
def caps(set_settings, customer):
    from uuid import uuid4

    from accounts.models import Account

    Account.objects.get_or_create(
        user=customer, defaults={"mobile": "+639" + str(uuid4().int)[:9]}
    )
    set_settings(
        cod_cap_basic=500,
        cod_cap_silver=2000,
        cod_cap_gold=3500,
        cod_cap_diamond=5000,
        downpayment_percent=50,
        online_payment_enabled=True,
        open_orders_new=5,
        open_orders_regular=5,
    )


def test_cod_above_the_tier_limit_is_refused(caps, place) -> None:
    with refused_order() as refused:
        place()  # 599 > 500 for Basic
    assert "₱500" in str(refused.value)
    assert "doesn't take it yet" in str(refused.value)


def test_higher_tier_has_a_higher_limit(caps, place, customer) -> None:
    from accounts.models import Account

    Account.objects.filter(user=customer).update(tier="silver")
    order, created = place()
    assert created and order.payment_method == "cod"


def test_down_payment_to_the_shops_qr(caps, place, shop) -> None:
    approved_qr(shop)
    order, _ = place(payment_method="online", downpayment=True)
    assert order.online_amount == Decimal("300.00")  # 50% of 599, rounded up
    with refused_order() as refused:
        place()
    assert "down payment" in str(refused.value)


def test_full_online_payment_is_fine(caps, place, shop) -> None:
    approved_qr(shop)
    order, created = place(payment_method="online")
    assert created and order.online_amount > Decimal("500")


def test_shop_rules_are_stricter_only(
    caps, place, shop, customer, api, merchant
) -> None:
    from accounts.models import Account

    Account.objects.filter(user=customer).update(tier="diamond")
    url = "/api/merchant/order-rules"
    too_high = api(merchant).patch(url, {"max_cod_total": "9000"}, format="json")
    assert too_high.status_code == 400
    reply = api(merchant).patch(url, {"max_cod_total": "550"}, format="json")
    assert reply.status_code == 200, reply.content
    with refused_order():
        place()


def test_max_per_item(caps, place, menu, customer) -> None:
    from accounts.models import Account

    Account.objects.filter(user=customer).update(tier="silver")
    menu["rice"].max_per_order = 2
    menu["rice"].save()
    with refused_order() as refused:
        place()  # 3 rice
    assert refused.value.field == "items"


def test_limit_is_shown_before_checkout(caps, api, customer, shop) -> None:
    from accounts.models import Account

    Account.objects.filter(user=customer).update(tier="silver")
    data = api(customer).get("/api/me/cod-limit", {"shop_id": shop.pk}).json()
    assert data["tier"] == "silver"
    assert Decimal(data["cod_limit"]) == Decimal("2000")
    assert data["message"] == "As a Silver customer you can pay up to ₱2,000 in cash."


def test_refusals_report(caps, api) -> None:
    from catalog.tests.factories import make_shop, make_user
    from ops.tests.test_ops import make_order

    shop = make_shop(name="Refused shop")
    make_order(shop, status="failed")
    make_order(shop, status="cancelled")
    data = api(make_user("admin")).get("/api/admin/reports/refusals").json()
    row = next(r for r in data["by_shop"] if r["name"] == "Refused shop")
    assert row["count"] == 2
    assert (
        api(make_user("customer")).get("/api/admin/reports/refusals").status_code == 403
    )

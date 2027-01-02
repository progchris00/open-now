"""Each shop sets its Senior/PWD discount percentage (M4).

The Senior Citizen and PWD discount is set by law (RA 9994, RA 10754: 20 %),
so a shop sets its own percentage but never below the floor
senior_pwd_discount_min_percent (admin setting, 20), and at most 100. A new
shop starts at senior_pwd_discount_percent (the old global setting).
Pricing, item changes and receipts use the shop's percentage, which the order
keeps as discount_percent.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

URL = "/api/merchant/shop/discount"


@pytest.fixture
def eligible(menu, set_settings):
    from catalog.models import Product

    set_settings(senior_pwd_discount_min_percent=20, senior_pwd_discount_percent=20)
    Product.objects.filter(pk=menu["adobo"].pk).update(discount_eligible=True)
    return menu


def test_the_merchant_sets_the_percent(api, merchant, shop, eligible) -> None:
    from audit.models import AuditLog

    reply = api(merchant).patch(URL, {"senior_pwd_percent": "25"}, format="json")

    assert reply.status_code == 200, reply.content
    assert reply.json()["senior_pwd_percent"] == "25.00"
    assert reply.json()["senior_pwd_min_percent"] == "20.00"
    shop.refresh_from_db()
    assert shop.senior_pwd_percent == Decimal("25")
    assert AuditLog.objects.filter(what="shop.discount_percent_changed").exists()


@pytest.mark.parametrize("percent", ["19.99", "100.01", "-5"])
def test_never_below_the_floor_or_above_100(api, merchant, eligible, percent) -> None:
    reply = api(merchant).patch(URL, {"senior_pwd_percent": percent}, format="json")

    assert reply.status_code == 400


def test_only_merchants(api, eligible) -> None:
    from catalog.tests.factories import make_user

    assert (
        api(make_user("customer"))
        .patch(URL, {"senior_pwd_percent": "30"}, format="json")
        .status_code
        == 403
    )


def test_placing_uses_the_shops_percent(place, shop, eligible) -> None:
    shop.senior_pwd_percent = Decimal("30")
    shop.save(update_fields=["senior_pwd_percent"])

    order, _ = place(senior_pwd=True)

    # 30 % of the eligible 250 only.
    assert order.discount == Decimal("75.00")
    assert order.discount_percent == Decimal("30")


def test_the_quote_says_the_percent(api, shop, eligible) -> None:
    shop.senior_pwd_percent = Decimal("30")
    shop.save(update_fields=["senior_pwd_percent"])
    lines = [{"product_id": eligible["adobo"].pk, "quantity": 1}]

    body = (
        api()
        .post("/api/orders/quote", {"lines": lines, "senior_pwd": True}, format="json")
        .json()
    )

    assert body["discount"] == "75.00"
    assert body["discount_percent"] == "30.00"


def test_a_new_shop_starts_at_the_default(set_settings) -> None:
    from catalog.tests.factories import food_category, make_area, make_user
    from shops.services import ShopDetails, sign_up

    set_settings(senior_pwd_discount_percent=22)
    user = make_user("customer")
    area = make_area()
    shop = sign_up(
        user.account,
        ShopDetails(
            name="New shop",
            category=food_category(),
            area=area,
            barangay="Poblacion",
            street="",
            landmark="",
            latitude=area.center.y,
            longitude=area.center.x,
        ),
    )

    assert shop.senior_pwd_percent == Decimal("22")


def test_item_change_keeps_the_orders_percent(place, shop, merchant, eligible) -> None:
    from orders.changes import _retotal
    from orders.models import Order

    shop.senior_pwd_percent = Decimal("30")
    shop.save(update_fields=["senior_pwd_percent"])
    order, _ = place(senior_pwd=True)
    shop.senior_pwd_percent = Decimal("50")
    shop.save(update_fields=["senior_pwd_percent"])

    _retotal(Order.objects.get(pk=order.pk))

    order.refresh_from_db()
    assert order.discount == Decimal("75.00")


def test_the_floor_setting_is_described() -> None:
    from settings_store.descriptions import DESCRIPTIONS

    assert "senior_pwd_discount_min_percent" in DESCRIPTIONS

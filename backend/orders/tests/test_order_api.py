"""The checkout API: quote, place and read orders (S2-08.1, S2-11.1, S2-12).

Rules:
- POST /api/orders/quote is public: it prices a cart (options included) with
  the delivery fee from the shop to the customer's pin, or to the area
  center without one, the service fee and the Senior/PWD discount, all from
  admin settings. Nothing the client says about money is used.
- POST /api/orders is for a signed-in customer with an Idempotency-Key. The
  delivery details (name, barangay, street, landmark) are required; the
  number is the verified one on the account. The server works out the
  distance itself.
- Order limits (S2-14): too many open orders is refused (409); an order
  over the customer's limit is placed but held for a call from the shop.
- GET /api/orders and /api/orders/{id} show only the customer's own orders.
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

QUOTE_URL = "/api/orders/quote"
ORDERS_URL = "/api/orders"


@pytest.fixture
def signed_in(set_settings):
    from catalog.tests.factories import make_user

    return make_user("customer")


@pytest.fixture
def options(menu):
    from catalog.models import ProductOption

    return {
        "extra": ProductOption.objects.create(
            product=menu["adobo"], name="Extra rice", price_change=Decimal("20.00")
        ),
        "small": ProductOption.objects.create(
            product=menu["adobo"], name="Small", price_change=Decimal("-50.00")
        ),
    }


def lines(menu, **adobo):
    return [
        {"product_id": menu["adobo"].pk, "quantity": 1, **adobo},
        {"product_id": menu["rice"].pk, "quantity": 3},
    ]


def details(**extra):
    return {
        "name": "Juan dela Cruz",
        "barangay": "Poblacion",
        "street": "12 Rizal St.",
        "landmark": "Blue gate beside the chapel",
        "note": "Call when outside",
        **extra,
    }


def at_shop(menu):
    """A pin on the shop itself, so the distance is 0 km."""
    location = menu["adobo"].shop.location
    return {"lat": location.y, "lng": location.x}


def place(api, user, menu, *, key=None, **body):
    payload = {
        "lines": lines(menu),
        **details(),
        "pin": at_shop(menu),
        "bill": "1000.00",
        "senior_pwd": False,
        **body,
    }
    return api(user).post(
        ORDERS_URL,
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY=key or uuid4().hex,
    )


# --- Quote -------------------------------------------------------------------------


def test_quote_prices_the_cart_from_settings(api, menu) -> None:
    response = api().post(
        QUOTE_URL, {"lines": lines(menu), "pin": at_shop(menu)}, format="json"
    )

    assert response.status_code == 200, response.content
    body = response.json()
    # 250 + 3 x 95 = 535 items; 0 km: 39 base; 5 service fee.
    assert body["items_total"] == "535.00"
    assert body["delivery_fee"] == "39.00"
    assert body["service_fee"] == "5.00"
    assert body["discount"] == "0.00"
    assert body["total"] == "579.00"


def test_option_price_change_applied(api, menu, options) -> None:
    response = api().post(
        QUOTE_URL,
        {"lines": lines(menu, option_ids=[options["extra"].pk]), "pin": at_shop(menu)},
        format="json",
    )

    body = response.json()
    assert body["items_total"] == "555.00"
    assert body["lines"][0]["unit_price"] == "270.00"


def test_option_of_another_product_is_refused(api, menu, options) -> None:
    from catalog.models import ProductOption

    other = ProductOption.objects.create(
        product=menu["rice"], name="Garlic", price_change=Decimal("5.00")
    )
    response = api().post(
        QUOTE_URL,
        {"lines": lines(menu, option_ids=[other.pk]), "pin": at_shop(menu)},
        format="json",
    )

    assert response.status_code == 400
    assert response.json()["field"] == "items"


def test_quote_without_pin_uses_the_area_center(api, menu, set_settings) -> None:
    response = api().post(QUOTE_URL, {"lines": lines(menu)}, format="json")

    fee = Decimal(response.json()["delivery_fee"])
    # The factory shop is about 1 km from its area center: 39 + 10 x ~1.
    assert Decimal("48") <= fee <= Decimal("50")


def test_quote_applies_the_senior_pwd_discount(api, menu, set_settings) -> None:
    from catalog.models import Product

    Product.objects.filter(pk=menu["adobo"].pk).update(discount_eligible=True)
    set_settings(senior_pwd_discount_percent=20)

    body = (
        api()
        .post(
            QUOTE_URL,
            {"lines": lines(menu), "pin": at_shop(menu), "senior_pwd": True},
            format="json",
        )
        .json()
    )

    # 20% of the eligible 250 only.
    assert body["discount"] == "50.00"
    assert body["total"] == "529.00"


def test_quote_refuses_a_closed_shop(api, menu) -> None:
    from catalog.models import StoreHours

    StoreHours.objects.filter(shop=menu["adobo"].shop).update(closed=True)

    response = api().post(QUOTE_URL, {"lines": lines(menu)}, format="json")
    assert response.status_code == 400
    assert response.json()["field"] == "shop"


# --- Place -------------------------------------------------------------------------


def test_customer_places_an_order(api, signed_in, menu) -> None:
    from orders.models import Order

    response = place(api, signed_in, menu)

    assert response.status_code == 201, response.content
    body = response.json()
    order = Order.objects.get(pk=body["id"])
    assert order.customer == signed_in
    assert order.status == "new"
    assert body["total"] == "579.00"
    assert body["change"] == "421.00"
    assert order.customer_name == "Juan dela Cruz"
    assert order.customer_mobile == signed_in.account.mobile
    assert order.landmark == "Blue gate beside the chapel"
    assert order.pin is not None
    assert body["shop"]["name"] == "Sample shop"


def test_options_and_note_are_kept_on_the_item(api, signed_in, menu, options) -> None:
    from orders.models import OrderItem

    response = place(
        api,
        signed_in,
        menu,
        lines=lines(menu, option_ids=[options["extra"].pk], note="No onions"),
    )

    item = OrderItem.objects.get(order_id=response.json()["id"], product=menu["adobo"])
    assert item.options == ["Extra rice"]
    assert item.note == "No onions"
    assert item.unit_price == Decimal("270.00")


def test_same_product_with_different_options_is_two_lines(
    api, signed_in, menu, options
) -> None:
    response = place(
        api,
        signed_in,
        menu,
        lines=[
            {"product_id": menu["adobo"].pk, "quantity": 1},
            {
                "product_id": menu["adobo"].pk,
                "quantity": 1,
                "option_ids": [options["small"].pk],
            },
        ],
    )

    assert response.status_code == 201, response.content
    assert response.json()["items_total"] == "450.00"


def test_landmark_is_required(api, signed_in, menu) -> None:
    response = place(api, signed_in, menu, landmark="")

    assert response.status_code == 400
    assert "landmark" in response.json()


def test_idempotency_key_is_required(api, signed_in, menu) -> None:
    response = api(signed_in).post(
        ORDERS_URL,
        {"lines": lines(menu), **details(), "bill": "1000.00"},
        format="json",
    )

    assert response.status_code == 400
    assert response.json()["field"] == "idempotency_key"


def test_same_key_returns_the_first_order(api, signed_in, menu) -> None:
    key = uuid4().hex
    first = place(api, signed_in, menu, key=key)
    again = place(api, signed_in, menu, key=key)

    assert again.status_code == 200
    assert again.json()["id"] == first.json()["id"]


def test_key_reused_for_another_order_conflicts(api, signed_in, menu) -> None:
    key = uuid4().hex
    place(api, signed_in, menu, key=key)
    other = place(api, signed_in, menu, key=key, bill="2000.00")

    assert other.status_code == 409


def test_bill_too_small_is_refused(api, signed_in, menu) -> None:
    response = place(api, signed_in, menu, bill="100.00")

    assert response.status_code == 400
    assert response.json()["field"] == "bill"


def test_admins_cannot_place_orders(api, set_settings, menu) -> None:
    """X1: customers, merchants and riders may order; admins may not."""
    from catalog.tests.factories import make_user

    assert place(api, make_user("admin"), menu).status_code == 403


def test_anonymous_cannot_place_orders(api, menu) -> None:
    response = api().post(ORDERS_URL, {}, format="json")

    assert response.status_code == 403


# --- Limits (S2-14) ----------------------------------------------------------------


def test_too_many_open_orders_refused(api, signed_in, menu, set_settings) -> None:
    set_settings(open_orders_new=1)

    assert place(api, signed_in, menu).status_code == 201
    second = place(api, signed_in, menu)

    assert second.status_code == 409
    assert second.json()["field"] == "limits"


def test_order_over_the_limit_is_held_for_a_shop_call(
    api, signed_in, menu, set_settings
) -> None:
    set_settings(limit_new_customer=100)

    response = place(api, signed_in, menu)

    assert response.status_code == 201
    assert response.json()["needs_shop_call"] is True


# --- Read --------------------------------------------------------------------------


def test_customer_reads_own_orders_only(api, signed_in, menu, set_settings) -> None:
    from catalog.tests.factories import make_user

    set_settings(open_orders_new=5)
    mine = place(api, signed_in, menu).json()["id"]
    theirs = place(api, make_user("customer"), menu).json()["id"]

    listed = [order["id"] for order in api(signed_in).get(ORDERS_URL).json()]
    assert mine in listed and theirs not in listed

    detail = api(signed_in).get(f"{ORDERS_URL}/{mine}")
    assert detail.status_code == 200
    assert [item["name"] for item in detail.json()["items"]] == [
        "Chicken adobo",
        "Garlic rice",
    ]
    assert detail.json()["history"][0]["status"] == "new"
    assert api(signed_in).get(f"{ORDERS_URL}/{theirs}").status_code == 404


def test_order_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema[QUOTE_URL]["POST"] is not None
    assert schema[ORDERS_URL]["POST"] is not None
    assert schema[ORDERS_URL]["GET"] is not None
    assert schema["/api/orders/{id}"]["GET"] is not None


def test_a_pin_outside_delivery_is_refused(api, signed_in, menu, set_settings) -> None:
    """A3: an order to a pin beyond delivery_max_km is refused, not warned."""
    set_settings(delivery_max_km=10)
    shop = menu["adobo"].shop
    far = {"lat": shop.location.y + 0.3, "lng": shop.location.x}

    response = place(api, signed_in, menu, pin=far)

    assert response.status_code == 400, response.content
    assert response.json()["field"] == "pin"

"""Riders and merchants can also order as customers (X1).

One account, two hats: any active customer, merchant or rider may shop;
admins may not (they use a separate customer account). No conflicts:
- a merchant can't order from their own shop;
- a rider is never offered or assigned their own order;
- "my orders" are only the orders the account placed.
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

from .test_order_api import ORDERS_URL, at_shop, details, lines


def make(role):
    from catalog.tests.factories import make_user

    return make_user(role)


def place(api, user, menu):
    return api(user).post(
        ORDERS_URL,
        {
            "lines": lines(menu),
            **details(),
            "pin": at_shop(menu),
            "bill": "1000.00",
            "senior_pwd": False,
        },
        format="json",
        HTTP_IDEMPOTENCY_KEY=uuid4().hex,
    )


@pytest.mark.parametrize("role", ["customer", "merchant", "rider"])
def test_customers_merchants_and_riders_can_order(api, menu, role) -> None:
    response = place(api, make(role), menu)

    assert response.status_code == 201, response.content


def test_admins_cannot_order(api, menu) -> None:
    response = place(api, make("admin"), menu)

    assert response.status_code == 403


def test_a_merchant_cannot_order_from_their_own_shop(api, menu, merchant) -> None:
    response = place(api, merchant, menu)

    assert response.status_code == 400
    assert response.json()["field"] == "shop"


def test_my_orders_are_only_what_i_placed(api, menu) -> None:
    rider = make("rider")
    order_id = place(api, rider, menu).json()["id"]

    mine = api(rider).get(ORDERS_URL).json()

    assert [row["id"] for row in mine] == [order_id]


@pytest.fixture
def own_order(set_settings, shop, menu):
    """A Ready order placed by a rider who is also online in the area."""
    from django.contrib.gis.geos import Point

    from orders.services import CartLine, place_order
    from orders.transitions import transition
    from riders.models import Rider

    user = make("rider")
    rider = Rider.objects.create(
        user=user,
        area=shop.area,
        status="approved",
        online=True,
        cash_on_hand=Decimal("1000.00"),
        location=Point(shop.location.x, shop.location.y, srid=4326),
    )
    order, _ = place_order(
        customer=user,
        lines=[CartLine(product_id=menu["adobo"].pk, quantity=1)],
        distance_km=Decimal("1"),
        bill=Decimal("1000.00"),
        payment_method="cod",
        idempotency_key=uuid4().hex,
    )
    from orders.codes import mark_confirmed

    order = mark_confirmed(order.pk)
    for status in ("accepted", "preparing", "ready"):
        transition(order_id=order.pk, to=status, by=shop.owner)
    return order, rider


def test_a_rider_is_never_offered_their_own_order(own_order) -> None:
    from riders.dispatch import candidates

    order, rider = own_order

    assert rider not in candidates(order)


def test_a_rider_cannot_be_assigned_their_own_order(own_order) -> None:
    from riders.dispatch import OfferError, assign_rider

    order, rider = own_order

    with pytest.raises(OfferError) as refused:
        assign_rider(order.pk, rider, by=make("admin"))
    assert refused.value.code == "own_order"


def test_a_rider_can_report_a_problem_with_their_order(api, menu) -> None:
    from orders.models import Order

    rider = make("rider")
    order_id = place(api, rider, menu).json()["id"]
    Order.objects.filter(pk=order_id).update(status="delivered")

    response = api(rider).post(
        "/api/complaints",
        {"order": order_id, "type": "late", "details": "Very late"},
        format="json",
    )

    assert response.status_code == 201, response.content

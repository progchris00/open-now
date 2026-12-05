"""Customer tracks the order status (S3-04.1).

GET /api/orders/{id} (the customer's own order) carries what the status
screen needs: the status and its history with times, the cash to prepare
(total, bill, change) and, once a rider has the order (Ready with a rider,
or With rider), the rider's number to call. The number is not shown before
or after. Other customers get 404, other roles 403.
"""

from __future__ import annotations

import pytest


@pytest.fixture
def buyer(set_settings):
    from catalog.tests.factories import make_user

    return make_user("customer")


@pytest.fixture
def rider(shop):
    from catalog.tests.factories import make_user
    from riders.models import Rider

    return Rider.objects.create(
        user=make_user("rider"),
        area=shop.area,
        status="approved",
        online=True,
        location=shop.location,
    )


def test_status_payload_for_customer(api, place, buyer, merchant) -> None:
    from orders.transitions import transition

    order, _ = place(customer=buyer)
    transition(order_id=order.pk, to="accepted", by=merchant)

    body = api(buyer).get(f"/api/orders/{order.pk}").json()

    assert body["status"] == "accepted"
    assert [row["status"] for row in body["history"]] == ["new", "accepted"]
    assert all(row["changed_at"] for row in body["history"])
    assert (body["total"], body["bill"], body["change"]) == (
        "599.00",
        "1000.00",
        "401.00",
    )
    assert body["rider"] is None


def test_rider_shown_once_assigned(api, place, buyer, rider) -> None:
    from orders.models import Order

    order, _ = place(customer=buyer)
    Order.objects.filter(pk=order.pk).update(status="ready", rider=rider)
    assert api(buyer).get(f"/api/orders/{order.pk}").json()["rider"] == {
        "name": rider.name,  # R0
        "mobile": rider.user.account.mobile,
    }

    Order.objects.filter(pk=order.pk).update(status="with_rider")
    assert api(buyer).get(f"/api/orders/{order.pk}").json()["rider"] is not None

    Order.objects.filter(pk=order.pk).update(status="delivered")
    assert api(buyer).get(f"/api/orders/{order.pk}").json()["rider"] is None


def test_only_the_customer(api, place, buyer, merchant) -> None:
    from catalog.tests.factories import make_user

    order, _ = place(customer=buyer)

    assert api(make_user("customer")).get(f"/api/orders/{order.pk}").status_code == 404
    # X1: a merchant may shop too, but someone else's order stays hidden.
    assert api(merchant).get(f"/api/orders/{order.pk}").status_code == 404


def test_tracking_is_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/orders/{id}"]["GET"] is not None

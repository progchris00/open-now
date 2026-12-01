"""Ask customers to confirm unusual orders (S3-02.1).

An order is unusual when, at placing:
- one line has at least unusual_item_quantity of an item, or
- it is at least the customer's unusual_orders_per_hour-th order in the
  past hour.
An unusual order waits for the customer: POST /api/orders/{id}/confirm
(only that customer) records confirmed_at. The shop sees it but can't
accept it until then. The unusual confirm timer cancels it, with nothing
owed, when it is still unconfirmed after unusual_confirm_minutes. Every
number comes from the settings.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone


@pytest.fixture
def rules(set_settings):
    set_settings(
        unusual_item_quantity=10, unusual_orders_per_hour=3, unusual_confirm_minutes=10
    )


@pytest.fixture
def buyer(set_settings):
    """A signed-in customer account (the API checks the role)."""
    from catalog.tests.factories import make_user

    return make_user("customer")


@pytest.fixture
def candy(shop):
    from catalog.tests.factories import make_product

    return make_product(shop, "Candy", "5.00")


def test_flag_rules(rules, place, customer, candy) -> None:
    from orders.models import Order
    from orders.services import CartLine

    normal, _ = place()
    assert normal.unusual is False
    Order.objects.filter(pk=normal.pk).update(status=Order.Status.CANCELLED)

    many, _ = place(lines=[CartLine(product_id=candy.pk, quantity=10)])
    assert many.unusual is True
    Order.objects.filter(pk=many.pk).update(status=Order.Status.CANCELLED)

    third, _ = place()
    assert third.unusual is True


def test_orders_from_earlier_do_not_count(rules, place) -> None:
    from orders.models import Order

    for _ in range(2):
        order, _ = place()
        Order.objects.filter(pk=order.pk).update(
            status=Order.Status.CANCELLED,
            created_at=timezone.now() - timedelta(hours=2),
        )

    order, _ = place()
    assert order.unusual is False


def test_confirm_moves_on(rules, place, candy, buyer, api, merchant) -> None:
    from orders.services import CartLine
    from orders.transitions import TransitionError, transition

    order, _ = place(customer=buyer, lines=[CartLine(product_id=candy.pk, quantity=12)])

    with pytest.raises(TransitionError) as refused:
        transition(order_id=order.pk, to="accepted", by=merchant)
    assert refused.value.code == "needs_confirmation"

    response = api(buyer).post(f"/api/orders/{order.pk}/confirm")
    assert response.status_code == 200, response.content
    assert response.json()["confirmed_at"] is not None
    again = api(buyer).post(f"/api/orders/{order.pk}/confirm")
    assert again.json()["confirmed_at"] == response.json()["confirmed_at"]

    order, changed = transition(order_id=order.pk, to="accepted", by=merchant)
    assert changed and order.status == "accepted"


def test_only_the_customer_confirms(rules, place, candy, api, merchant) -> None:
    from catalog.tests.factories import make_user
    from orders.services import CartLine

    order, _ = place(lines=[CartLine(product_id=candy.pk, quantity=12)])
    stranger = make_user("customer")

    # X1: merchants may shop, but can't confirm someone else's order.
    assert api(merchant).post(f"/api/orders/{order.pk}/confirm").status_code == 404
    assert api(stranger).post(f"/api/orders/{order.pk}/confirm").status_code == 404
    assert api().post(f"/api/orders/{order.pk}/confirm").status_code in (401, 403)


def test_timeout_cancels(rules, place, candy) -> None:
    from cash.models import CashRecord
    from orders.services import CartLine
    from orders.tasks import unusual_confirm_expired

    order, _ = place(lines=[CartLine(product_id=candy.pk, quantity=12)])

    early = unusual_confirm_expired(order.pk, now=timezone.now())
    assert early == "new"

    later = timezone.now() + timedelta(minutes=11)
    assert unusual_confirm_expired(order.pk, now=later) == "cancelled"
    order.refresh_from_db()
    assert order.status_history.last().reason.startswith("Not confirmed")
    assert not CashRecord.objects.filter(order=order).exists()


def test_confirmed_orders_are_left_alone(rules, place, candy, customer) -> None:
    from orders.services import CartLine, confirm_order
    from orders.tasks import unusual_confirm_expired

    order, _ = place(lines=[CartLine(product_id=candy.pk, quantity=12)])
    confirm_order(order.pk, customer)

    later = timezone.now() + timedelta(minutes=11)
    assert unusual_confirm_expired(order.pk, now=later) == "new"


def test_the_order_shows_the_deadline(rules, place, candy, buyer, api) -> None:
    from orders.services import CartLine

    order, _ = place(customer=buyer, lines=[CartLine(product_id=candy.pk, quantity=12)])

    body = api(buyer).get(f"/api/orders/{order.pk}").json()

    assert body["unusual"] is True
    assert body["confirmed_at"] is None
    assert body["confirm_by"] is not None


def test_confirm_is_in_the_contract(rules) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/orders/{id}/confirm"]["POST"] is not None

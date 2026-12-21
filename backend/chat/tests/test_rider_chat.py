"""UI44-2: the rider and the customer chat about one order.

- GET/POST /api/rider/orders/{id}/chat: the order's rider only.
- GET/POST /api/orders/{id}/rider-chat: the order's customer only.
- POST …/read marks the other side's messages read.
- Writable while the order is ready or with the rider (and has a rider);
  read-only for an hour after it ends, then gone (404).
- At most 500 characters; 20 messages a minute per person (429).
- Anyone else, including a rider the order was moved away from, gets 404.
- The GET says how many of the other side's messages are unread; the
  rider's current task and the customer's order carry that count too.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user


def make_rider(area, **extra):
    from riders.models import Rider

    values = {"status": "approved", "name": "Juan", **extra}
    return Rider.objects.create(user=make_user("rider"), area=area, **values)


def make_order(shop, customer, rider, status="with_rider"):
    from ops.tests.test_ops import make_order as base
    from orders.models import Order

    order = base(shop, status=status)
    Order.objects.filter(pk=order.pk).update(customer=customer, rider=rider)
    order.refresh_from_db()
    return order


def rider_url(order) -> str:
    return f"/api/rider/orders/{order.pk}/chat"


def customer_url(order) -> str:
    return f"/api/orders/{order.pk}/rider-chat"


@pytest.fixture
def shop(set_settings):
    return make_shop(name="Lola's Kitchen")


@pytest.fixture
def rider(shop):
    return make_rider(shop.area)


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


@pytest.fixture
def order(shop, customer, rider):
    return make_order(shop, customer, rider)


def test_rider_and_customer_talk(api, order, rider, customer) -> None:
    sent = api(rider.user).post(rider_url(order), {"body": "I'm here"}, format="json")
    assert sent.status_code == 201, sent.content
    assert (
        api(customer)
        .post(customer_url(order), {"body": "Coming out"}, format="json")
        .status_code
        == 201
    )
    seen = api(customer).get(customer_url(order)).json()
    assert [(m["side"], m["body"]) for m in seen["messages"]] == [
        ("rider", "I'm here"),
        ("customer", "Coming out"),
    ]
    assert seen["open"] is True
    assert seen["rider_name"] == "Juan"
    # Neither side's number is in the chat.
    assert "mobile" not in str(seen).lower()


def test_unread_counts_and_read(api, order, rider, customer) -> None:
    api(customer).post(customer_url(order), {"body": "Gate is blue"}, format="json")
    api(customer).post(customer_url(order), {"body": "Near the store"}, format="json")
    assert api(rider.user).get(rider_url(order)).json()["unread"] == 2
    assert api(rider.user).post(f"{rider_url(order)}/read").status_code == 204
    assert api(rider.user).get(rider_url(order)).json()["unread"] == 0
    # The customer's own messages are never unread for them.
    assert api(customer).get(customer_url(order)).json()["unread"] == 0


def test_after_since_id(api, order, rider, customer) -> None:
    first = (
        api(rider.user)
        .post(rider_url(order), {"body": "On my way"}, format="json")
        .json()
    )
    api(rider.user).post(rider_url(order), {"body": "About 5 minutes"}, format="json")
    rows = (
        api(customer)
        .get(customer_url(order), {"after": first["id"]})
        .json()["messages"]
    )
    assert [m["body"] for m in rows] == ["About 5 minutes"]


def test_strangers_get_404(api, order, shop) -> None:
    other_customer = make_user("customer")
    other_rider = make_rider(shop.area)
    assert api(other_customer).get(customer_url(order)).status_code == 404
    assert api(other_rider.user).get(rider_url(order)).status_code == 404
    assert (
        api(other_rider.user)
        .post(rider_url(order), {"body": "hi"}, format="json")
        .status_code
        == 404
    )
    assert api(shop.owner).get(customer_url(order)).status_code in (403, 404)


def test_moved_to_another_rider(api, order, rider, shop) -> None:
    from orders.models import Order

    api(rider.user).post(rider_url(order), {"body": "On my way"}, format="json")
    new = make_rider(shop.area, name="Pedro")
    Order.objects.filter(pk=order.pk).update(rider=new)
    assert api(rider.user).get(rider_url(order)).status_code == 404
    rows = api(new.user).get(rider_url(order)).json()["messages"]
    assert [m["body"] for m in rows] == ["On my way"]


@pytest.mark.parametrize("status", ["new", "accepted", "preparing"])
def test_not_open_before_pickup_stage(api, shop, customer, rider, status) -> None:
    early = make_order(shop, customer, rider, status=status)
    reply = api(rider.user).post(rider_url(early), {"body": "hi"}, format="json")
    assert reply.status_code == 409
    assert reply.json()["code"] == "chat_closed"


def test_ready_with_a_rider_is_open(api, shop, customer, rider) -> None:
    ready = make_order(shop, customer, rider, status="ready")
    assert (
        api(rider.user)
        .post(rider_url(ready), {"body": "Picking up"}, format="json")
        .status_code
        == 201
    )


def test_read_only_for_an_hour_after_the_end_then_gone(
    api, order, rider, customer
) -> None:
    from orders.models import Order, OrderStatusHistory

    api(rider.user).post(rider_url(order), {"body": "Here"}, format="json")
    Order.objects.filter(pk=order.pk).update(status="delivered")
    OrderStatusHistory.objects.create(order=order, status="delivered")
    after = api(customer).get(customer_url(order)).json()
    assert after["open"] is False
    assert [m["body"] for m in after["messages"]] == ["Here"]
    closed = api(customer).post(customer_url(order), {"body": "Thanks"}, format="json")
    assert closed.status_code == 409 and closed.json()["code"] == "chat_closed"
    OrderStatusHistory.objects.filter(order=order).update(
        created_at=timezone.now() - timedelta(minutes=61)
    )
    assert api(customer).get(customer_url(order)).status_code == 404
    assert api(rider.user).get(rider_url(order)).status_code == 404


def test_length_and_blank(api, order, rider) -> None:
    assert (
        api(rider.user)
        .post(rider_url(order), {"body": "x" * 501}, format="json")
        .status_code
        == 400
    )
    assert (
        api(rider.user)
        .post(rider_url(order), {"body": "   "}, format="json")
        .status_code
        == 400
    )


def test_rate_limit(api, order, customer) -> None:
    client = api(customer)
    for n in range(20):
        assert (
            client.post(
                customer_url(order), {"body": f"m{n}"}, format="json"
            ).status_code
            == 201
        )
    reply = client.post(customer_url(order), {"body": "one more"}, format="json")
    assert reply.status_code == 429


def test_current_task_carries_unread(api, order, rider, customer) -> None:
    api(customer).post(customer_url(order), {"body": "Blue gate"}, format="json")
    task = api(rider.user).get("/api/rider/task").json()["order"]
    assert task["id"] == order.pk
    assert task["chat_unread"] == 1


def test_customer_order_carries_unread(api, order, rider, customer) -> None:
    api(rider.user).post(rider_url(order), {"body": "I'm here"}, format="json")
    mine = api(customer).get(f"/api/orders/{order.pk}").json()
    assert mine["rider_chat_unread"] == 1

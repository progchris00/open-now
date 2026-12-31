"""UI77: GET /api/rider/chats, the rider's inbox.

- Openow support is always first; then order chats, newest message first.
- Only orders this rider carries, while the chat is visible (open, or ended
  under an hour ago); never another rider's order.
- First name only, no phone; unread counts the customer's unread messages.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user

from .test_rider_chat import make_order, make_rider

URL = "/api/rider/chats"


@pytest.fixture
def shop(set_settings):
    return make_shop(name="Lola's Kitchen")


@pytest.fixture
def rider(shop):
    return make_rider(shop.area)


def say(order, user, side, body, ago=0):
    from chat.models import RiderMessage

    message = RiderMessage.objects.create(
        order=order, sender=user, side=side, body=body
    )
    if ago:
        RiderMessage.objects.filter(pk=message.pk).update(
            created_at=timezone.now() - timedelta(minutes=ago)
        )
    return message


def test_support_first_then_newest_order(api, shop, rider) -> None:
    from orders.models import Order

    old = make_order(shop, make_user("customer"), rider)
    new = make_order(shop, make_user("customer"), rider)
    Order.objects.filter(pk=old.pk).update(customer_name="Maria Santos")
    Order.objects.filter(pk=new.pk).update(customer_name="Ben Cruz")
    say(old, old.customer, "customer", "Gate is blue", ago=10)
    say(new, rider.user, "rider", "On my way", ago=1)
    rows = api(rider.user).get(URL).json()
    assert [r["kind"] for r in rows] == ["support", "order", "order"]
    assert rows[0]["title"] == "Openow support"
    assert [r["order_id"] for r in rows[1:]] == [new.pk, old.pk]
    assert rows[1]["title"] == "Ben"
    assert rows[1]["last_message"] == "On my way" and rows[1]["last_from_me"] is True
    assert (
        rows[2]["title"] == "Maria"
        and rows[2]["unread"] == 1
        and rows[2]["last_from_me"] is False
    )
    assert rows[2]["subtitle"] == f"Order #{old.pk} from Lola's Kitchen"
    assert rows[2]["open"] is True
    assert "Santos" not in str(rows) and "mobile" not in str(rows).lower()


def test_never_another_riders_order(api, shop, rider) -> None:
    other = make_rider(shop.area, name="Pedro")
    order = make_order(shop, make_user("customer"), other)
    say(order, order.customer, "customer", "Hello")
    assert [r["kind"] for r in api(rider.user).get(URL).json()] == ["support"]


def test_ended_chats_show_for_an_hour(api, shop, rider) -> None:
    from orders.models import Order, OrderStatusHistory

    order = make_order(shop, make_user("customer"), rider, status="delivered")
    say(order, rider.user, "rider", "I'm here")
    step = OrderStatusHistory.objects.create(order=order, status="delivered")
    rows = api(rider.user).get(URL).json()
    assert rows[1]["order_id"] == order.pk and rows[1]["open"] is False
    OrderStatusHistory.objects.filter(pk=step.pk).update(
        changed_at=timezone.now() - timedelta(hours=2)
    )
    Order.objects.filter(pk=order.pk).update(status="delivered")
    assert [r["kind"] for r in api(rider.user).get(URL).json()] == ["support"]


def test_quiet_order_before_pickup_is_not_listed(api, shop, rider) -> None:
    make_order(shop, make_user("customer"), rider, status="preparing")
    assert [r["kind"] for r in api(rider.user).get(URL).json()] == ["support"]


def test_open_order_without_messages_is_listed(api, shop, rider) -> None:
    order = make_order(shop, make_user("customer"), rider)
    rows = api(rider.user).get(URL).json()
    assert (
        rows[1]["order_id"] == order.pk
        and rows[1]["last_message"] == ""
        and rows[1]["title"]
    )


def test_riders_only(api, shop) -> None:
    assert api(make_user("customer")).get(URL).status_code == 403

"""Idempotency keys on rider POSTs (S4-03.2).

The rider's phone queues Paid, Collected, Delivered and Problem taps while
there is no signal and sends them later with an Idempotency-Key header. A
repeated request with the same key gets the first answer back and changes
nothing; the same key on another action is refused (409 key_reused). Keys
belong to the user who sent them. Without the header nothing changes.
Old keys are pruned after idempotency_key_days.
"""

from __future__ import annotations

from datetime import timedelta
from uuid import uuid4

import pytest
from django.utils import timezone

from .conftest import make_user


def send(flow, action, key=None, body=None, user=None):
    headers = {"HTTP_IDEMPOTENCY_KEY": key} if key else {}
    return flow["api"](user or flow["rider"].user).post(
        f"/api/rider/orders/{flow['order'].pk}/{action}",
        body or {},
        format="json",
        **headers,
    )


@pytest.fixture
def at_the_door(flow):
    """Paid at pickup and handed over by the shop: the rider is at the door."""
    send(flow, "pickup")
    flow["api"](flow["shop"].owner).post(
        f"/api/merchant/orders/{flow['order'].pk}/received"
    )
    from .conftest import take_pickup_photo

    take_pickup_photo(flow)
    return flow


def test_repeat_request_with_same_key_is_ignored(at_the_door) -> None:
    from cash.models import CashRecord

    flow = at_the_door
    key = uuid4().hex
    first = send(flow, "collect", key, {"amount_received": "1000.00"})
    again = send(flow, "collect", key, {"amount_received": "1000.00"})

    assert first.status_code == 200, first.content
    assert again.status_code == 200
    assert again.json() == first.json()
    payments = CashRecord.objects.filter(order=flow["order"], type="customer_payment")
    assert payments.count() == 1


def test_delivered_sent_twice_is_recorded_once(at_the_door) -> None:
    flow = at_the_door
    send(flow, "collect", uuid4().hex, {"amount_received": "1000.00"})
    key = uuid4().hex

    assert send(flow, "delivered", key).status_code == 200
    assert send(flow, "delivered", key).status_code == 200
    assert flow["order"].status_history.filter(status="delivered").count() == 1


def test_a_refusal_is_replayed_too(flow) -> None:
    key = uuid4().hex
    first = send(flow, "delivered", key)
    again = send(flow, "delivered", key)

    assert first.status_code == again.status_code == 409
    assert again.json() == first.json()


def test_same_key_on_another_action_is_refused(flow) -> None:
    key = uuid4().hex
    send(flow, "pickup", key)

    response = send(flow, "delivered", key)

    assert response.status_code == 409
    assert response.json()["code"] == "key_reused"


def test_keys_belong_to_their_user(flow, area) -> None:
    from riders.models import Rider

    key = uuid4().hex
    send(flow, "pickup", key)
    other = Rider.objects.create(user=make_user("rider"), area=area, status="approved")

    assert send(flow, "pickup", key, user=other.user).status_code == 404


def test_without_a_key_nothing_changes(flow) -> None:
    assert send(flow, "pickup").status_code == 200
    assert send(flow, "pickup").status_code in (200, 409)


def test_a_key_must_be_short(flow) -> None:
    assert send(flow, "pickup", "x" * 200).status_code == 400


def test_old_keys_are_pruned(flow, set_settings) -> None:
    from core.models import IdempotencyKey
    from core.tasks import prune_idempotency_keys

    set_settings(idempotency_key_days=7)
    send(flow, "pickup", "old-key")
    send(flow, "delivered", "new-key")
    IdempotencyKey.objects.filter(key="old-key").update(
        created_at=timezone.now() - timedelta(days=8)
    )

    # The development database may hold other recent keys (e2e runs).
    assert prune_idempotency_keys() >= 1
    mine = IdempotencyKey.objects.filter(key__in=["old-key", "new-key"])
    assert list(mine.values_list("key", flat=True)) == ["new-key"]


def test_the_header_is_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    for action in ("pickup", "collect", "delivered", "fail"):
        operation = schema[f"/api/rider/orders/{{id}}/{action}"]["POST"]
        names = [parameter.name for parameter in operation.headers]
        assert "Idempotency-Key" in names

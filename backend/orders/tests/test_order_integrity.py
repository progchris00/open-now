"""Guarantees that hold even if a caller skips the service (S2-12.1).

The database refuses inconsistent money and duplicate idempotency keys,
placing an order is all-or-nothing, and the accept timer is only queued
once the order is committed.
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

SAMPLE_ROW = {
    "items_total": Decimal("535.00"),
    "delivery_fee": Decimal("59.00"),
    "service_fee": Decimal("5.00"),
    "discount": Decimal("0.00"),
    "total": Decimal("599.00"),
    "bill": Decimal("1000.00"),
    "change": Decimal("401.00"),
}


def shop_for_rows():
    from catalog.tests.factories import make_shop

    return make_shop()


def create_order_row(customer, **overrides):
    from orders.models import Order

    values = {
        "customer": customer,
        "shop": shop_for_rows(),
        "idempotency_key": uuid4().hex,
        "request_fingerprint": "0" * 64,
        **SAMPLE_ROW,
        **overrides,
    }
    return Order.objects.create(**values)


def assert_refused_by_database(customer, **overrides) -> None:
    from django.db import IntegrityError, transaction

    with pytest.raises(IntegrityError), transaction.atomic():
        create_order_row(customer, **overrides)


# --- Database constraints ----------------------------------------------------------


def test_consistent_row_is_accepted(customer) -> None:
    order = create_order_row(customer)

    assert order.pk is not None


@pytest.mark.parametrize(
    "overrides",
    [
        pytest.param(
            {"bill": Decimal("598.99"), "change": Decimal("-0.01")},
            id="bill-below-total",
        ),
        pytest.param(
            {"total": Decimal("600.00"), "change": Decimal("400.00")},
            id="total-not-the-sum",
        ),
        pytest.param({"change": Decimal("400.00")}, id="change-not-bill-minus-total"),
        pytest.param(
            {
                "items_total": Decimal("-1.00"),
                "total": Decimal("63.00"),
                "change": Decimal("937.00"),
            },
            id="negative-items",
        ),
        pytest.param(
            {
                "discount": Decimal("700.00"),
                "total": Decimal("-101.00"),
                "change": Decimal("1101.00"),
            },
            id="negative-total",
        ),
        pytest.param({"payment_method": "gcash"}, id="unknown-method"),
    ],
)
def test_database_refuses_inconsistent_money(customer, overrides) -> None:
    assert_refused_by_database(customer, **overrides)


def test_database_refuses_duplicate_idempotency_key(customer) -> None:
    key = uuid4().hex
    create_order_row(customer, idempotency_key=key)

    assert_refused_by_database(customer, idempotency_key=key)


def test_database_refuses_inconsistent_line_total(customer, menu) -> None:
    from django.db import IntegrityError, transaction

    from orders.models import OrderItem

    order = create_order_row(customer)
    with pytest.raises(IntegrityError), transaction.atomic():
        OrderItem.objects.create(
            order=order,
            product=menu["rice"],
            name="Garlic rice",
            unit_price=Decimal("95.00"),
            quantity=3,
            line_total=Decimal("95.00"),
        )


def test_database_refuses_zero_quantity(customer, menu) -> None:
    from django.db import IntegrityError, transaction

    from orders.models import OrderItem

    order = create_order_row(customer)
    with pytest.raises(IntegrityError), transaction.atomic():
        OrderItem.objects.create(
            order=order,
            product=menu["rice"],
            name="Garlic rice",
            unit_price=Decimal("95.00"),
            quantity=0,
            line_total=Decimal("0.00"),
        )


def test_products_with_orders_cannot_be_deleted(place, menu) -> None:
    from django.db.models import ProtectedError

    place()

    with pytest.raises(ProtectedError):
        menu["adobo"].delete()


# --- All or nothing ----------------------------------------------------------------


def place_sample(customer, menu, **overrides):
    from orders.services import CartLine, place_order

    values = {
        "customer": customer,
        "lines": [
            CartLine(product_id=menu["adobo"].pk, quantity=1),
            CartLine(product_id=menu["rice"].pk, quantity=3),
        ],
        "distance_km": Decimal("2"),
        "bill": Decimal("1000.00"),
        "payment_method": "cod",
        "idempotency_key": uuid4().hex,
        **overrides,
    }
    return place_order(**values)


def test_audit_failure_leaves_no_order_behind(customer, menu, monkeypatch) -> None:
    from orders import services
    from orders.models import Order, OrderItem, OrderStatusHistory

    def broken_record(**kwargs):
        raise RuntimeError("audit store is down")

    monkeypatch.setattr(services, "record", broken_record)

    with pytest.raises(RuntimeError):
        place_sample(customer, menu)

    assert not Order.objects.filter(customer=customer).exists()
    assert not OrderItem.objects.filter(order__customer=customer).exists()
    assert not OrderStatusHistory.objects.filter(order__customer=customer).exists()


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        pytest.param({"lines": []}, "items", id="empty-cart"),
        pytest.param({"quantity": 0}, "items", id="zero-quantity"),
        pytest.param(
            {"distance_km": Decimal("-0.001")}, "distance_km", id="negative-km"
        ),
    ],
)
def test_service_checks_its_own_input(customer, menu, overrides, field) -> None:
    """The service is safe to call without the serializer in front of it."""
    from orders.services import CartLine, PlacementError

    if "quantity" in overrides:
        overrides = {
            "lines": [CartLine(product_id=menu["adobo"].pk, quantity=0)],
        }

    with pytest.raises(PlacementError) as raised:
        place_sample(customer, menu, **overrides)

    assert raised.value.field == field


def test_other_integrity_errors_are_not_swallowed(customer, menu, monkeypatch) -> None:
    """Only a lost race on the key is turned into a replay."""
    from django.db import IntegrityError

    from orders import services

    def failing_create(**kwargs):
        raise IntegrityError("some other constraint")

    monkeypatch.setattr(services, "_create", failing_create)

    with pytest.raises(IntegrityError):
        place_sample(customer, menu)


def test_models_describe_themselves(place) -> None:
    from orders.models import Order

    order = Order.objects.get(pk=place()[0].pk)

    assert str(order) == f"Order {order.pk} (new)"
    assert str(order.items.get(name="Garlic rice")) == "3 x Garlic rice"
    assert str(order.items.first().product) == "Chicken adobo"
    assert str(order.status_history.get()) == f"Order {order.pk} -> new"


def test_service_returns_existing_order_on_replay(customer, menu) -> None:
    key = uuid4().hex

    first, first_created = place_sample(customer, menu, idempotency_key=key)
    again, again_created = place_sample(customer, menu, idempotency_key=key)

    assert (first_created, again_created) == (True, False)
    assert again.pk == first.pk


def test_lost_race_on_the_key_returns_the_winner(customer, menu, monkeypatch) -> None:
    """Two requests with the same key both pass the lookup; the database decides.

    The first request is committed (inside this test's savepoint) while the
    second one still believes the key is free, as happens when two requests
    arrive at the same time. The unique constraint makes the second insert fail
    and the service returns the first order instead of a second one.
    """
    from orders import services
    from orders.models import Order

    key = uuid4().hex
    winner, _ = place_sample(customer, menu, idempotency_key=key)

    real_lookup = services._existing_order
    calls = {"count": 0}

    def stale_lookup(*args, **kwargs):
        calls["count"] += 1
        if calls["count"] == 1:
            return None
        return real_lookup(*args, **kwargs)

    monkeypatch.setattr(services, "_existing_order", stale_lookup)

    loser, created = place_sample(customer, menu, idempotency_key=key)

    assert created is False
    assert loser.pk == winner.pk
    assert Order.objects.filter(idempotency_key=key).count() == 1


# --- After commit only ----------------------------------------------------------------


def test_timers_queued_only_after_commit(
    customer, menu, set_settings, monkeypatch
) -> None:
    """C3: placing queues only the order code timer; the accept timer and
    the shop's alert wait for the customer's confirmation. Both after
    commit."""
    from django.test import TestCase

    from orders import codes, tasks
    from orders.codes import mark_confirmed

    set_settings(accept_minutes=7, order_code_minutes=5)
    monkeypatch.setattr(codes, "queue_sms", lambda **kwargs: None)
    code_timers, queued, alerts = [], [], []
    monkeypatch.setattr(
        tasks.order_code_expired, "apply_async", lambda **kw: code_timers.append(kw)
    )
    monkeypatch.setattr(
        tasks.accept_timer_expired, "apply_async", lambda **kw: queued.append(kw)
    )
    monkeypatch.setattr(tasks.new_order_alert, "delay", alerts.append)
    placed_texts = []
    monkeypatch.setattr(tasks.order_placed_text, "delay", placed_texts.append)
    from shops import tasks as shop_tasks

    monkeypatch.setattr(
        shop_tasks.first_order_check, "apply_async", lambda **kw: alerts.append(kw)
    )

    with TestCase.captureOnCommitCallbacks(execute=False) as callbacks:
        order, _ = place_sample(customer, menu)

    assert code_timers == [], "queued before the transaction committed"
    # UI20-3: live hints for the admins' pages are after-commit too; skip them.
    from core.events import without_hints

    callbacks = without_hints(callbacks)
    assert len(callbacks) == 1
    callbacks[0]()
    assert code_timers == [{"args": [order.pk], "countdown": 5 * 60 + 5}]
    assert queued == [] and alerts == []

    with TestCase.captureOnCommitCallbacks(execute=False) as callbacks:
        mark_confirmed(order.pk)

    assert queued == []
    callbacks = without_hints(callbacks)
    assert len(callbacks) == 1
    callbacks[0]()
    assert queued == [{"args": [order.pk], "countdown": 7 * 60}]
    assert order.pk in alerts
    # C4: the order details text goes out with the confirmation too.
    assert placed_texts == [order.pk]


def test_nothing_queued_when_the_order_rolls_back(customer, menu, monkeypatch) -> None:
    from django.db import transaction
    from django.test import TestCase

    from orders import services

    def broken_record(**kwargs):
        raise RuntimeError("audit store is down")

    monkeypatch.setattr(services, "record", broken_record)

    with TestCase.captureOnCommitCallbacks(execute=False) as callbacks:
        with pytest.raises(RuntimeError), transaction.atomic():
            place_sample(customer, menu)

    assert callbacks == []


def test_broker_outage_does_not_fail_a_placed_order(
    customer, menu, monkeypatch, caplog
) -> None:
    """The order is committed before the timer is queued, so a broker error
    is logged rather than turned into a failed request."""
    from django.test import TestCase

    from orders import tasks
    from orders.models import Order

    def broker_down(**kwargs):
        raise ConnectionError("redis is unreachable")

    monkeypatch.setattr(tasks.order_code_expired, "apply_async", broker_down)

    with TestCase.captureOnCommitCallbacks(execute=True):
        order, created = place_sample(customer, menu)

    assert created is True
    assert Order.objects.filter(pk=order.pk).exists()
    assert "redis is unreachable" in caplog.text


def test_replay_does_not_queue_a_second_timer(customer, menu) -> None:
    from django.test import TestCase

    key = uuid4().hex
    with TestCase.captureOnCommitCallbacks(execute=False) as first:
        place_sample(customer, menu, idempotency_key=key)
    with TestCase.captureOnCommitCallbacks(execute=False) as second:
        place_sample(customer, menu, idempotency_key=key)

    from core.events import without_hints

    assert (len(without_hints(first)), len(without_hints(second))) == (1, 0)


def test_accept_timer_task_leaves_the_order_for_s2_16(customer, menu) -> None:
    """S2-16.1 cancels unaccepted orders. Until then the task only reads it."""
    from orders.models import Order
    from orders.tasks import accept_timer_expired

    order, _ = place_sample(customer, menu)

    assert accept_timer_expired(order.pk) == Order.Status.NEW
    assert accept_timer_expired(987654321) is None
    order.refresh_from_db()
    assert order.status == Order.Status.NEW

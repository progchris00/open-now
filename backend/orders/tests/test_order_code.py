"""Every order is confirmed with an SMS code (C3).

- Placing an order texts the customer a 6-digit code (only its hash is
  stored). The order waits unconfirmed: the shop does not see it and its
  accept timer does not start.
- POST /api/orders/{id}/confirm {code} (only that customer): the right code
  confirms the order; then the shop sees it and the accept timer starts.
  A wrong code says how many tries are left; after otp_max_attempts wrong
  codes the code is used up (a new one must be sent). After
  order_code_minutes the order can't be confirmed and is cancelled for free.
- POST /api/orders/{id}/resend-code sends a new code, at most once every
  otp_resend_seconds; the old code stops working.
- The unusual-order rules only flag the order for the shop.
"""

from __future__ import annotations

import re
from datetime import timedelta

import pytest
from django.utils import timezone


@pytest.fixture
def texts(monkeypatch, set_settings):
    set_settings(order_code_minutes=5, otp_max_attempts=3, otp_resend_seconds=30)
    sent: list[dict] = []
    from orders import codes

    monkeypatch.setattr(codes, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


@pytest.fixture
def buyer(set_settings):
    from catalog.tests.factories import make_user

    return make_user("customer")


@pytest.fixture
def waiting(place, buyer, texts):
    """A new order from buyer, not confirmed yet."""
    order, _ = place(customer=buyer, confirmed=False)
    return order


def code_in(text: dict) -> str:
    return re.search(r"\b(\d{6})\b", text["message"]).group(1)


def confirm(api, user, order, code):
    return api(user).post(
        f"/api/orders/{order.pk}/confirm", {"code": code}, format="json"
    )


def test_placing_texts_a_code(waiting, buyer, texts) -> None:
    assert waiting.confirmed_at is None
    assert len(texts) == 1
    assert texts[0]["to"] == buyer.account.mobile
    code = code_in(texts[0])
    waiting.refresh_from_db()
    assert waiting.confirm_code_hash and code not in waiting.confirm_code_hash


def test_the_right_code_confirms(api, buyer, waiting, texts) -> None:
    from audit.models import AuditLog
    from orders.transitions import accept_deadline

    reply = confirm(api, buyer, waiting, code_in(texts[0]))

    assert reply.status_code == 200, reply.content
    assert reply.json()["confirmed_at"] is not None
    waiting.refresh_from_db()
    assert AuditLog.objects.filter(
        what="order.confirmed", target_id=str(waiting.pk)
    ).exists()
    # The accept timer starts at confirmation, not at placing.
    from settings_store.cache import get_setting

    minutes = int(get_setting("accept_minutes"))
    assert accept_deadline(waiting) == waiting.confirmed_at + timedelta(minutes=minutes)


def test_a_wrong_code_says_how_many_tries_are_left(api, buyer, waiting, texts) -> None:
    wrong = "000000" if code_in(texts[0]) != "000000" else "111111"

    first = confirm(api, buyer, waiting, wrong)
    assert first.status_code == 400
    assert first.json()["code"] == "wrong_code"
    assert first.json()["tries_left"] == 2

    confirm(api, buyer, waiting, wrong)
    third = confirm(api, buyer, waiting, wrong)
    assert third.status_code == 429
    assert third.json()["code"] == "too_many_tries"
    # Used up: even the right code needs a new one now.
    assert confirm(api, buyer, waiting, code_in(texts[0])).status_code == 429


def test_expired(api, buyer, waiting, texts) -> None:
    from orders.models import Order

    Order.objects.filter(pk=waiting.pk).update(
        created_at=timezone.now() - timedelta(minutes=6)
    )

    reply = confirm(api, buyer, waiting, code_in(texts[0]))

    assert reply.status_code == 410
    assert reply.json()["code"] == "code_expired"


def test_resend(api, buyer, waiting, texts) -> None:
    from orders.models import Order

    too_soon = api(buyer).post(f"/api/orders/{waiting.pk}/resend-code")
    assert too_soon.status_code == 429
    assert too_soon.json()["code"] == "resend_too_soon"
    # UI70: the detail says how many seconds are left.
    assert re.fullmatch(
        r"Wait \d+ seconds? before asking again\.", too_soon.json()["detail"]
    )

    Order.objects.filter(pk=waiting.pk).update(
        confirm_code_sent_at=timezone.now() - timedelta(seconds=31)
    )
    again = api(buyer).post(f"/api/orders/{waiting.pk}/resend-code")
    assert again.status_code == 200, again.content
    assert again.json()["resend_after"] is not None
    assert len(texts) == 2
    old, new = code_in(texts[0]), code_in(texts[1])
    if old != new:
        assert confirm(api, buyer, waiting, old).status_code == 400
    assert confirm(api, buyer, waiting, new).status_code == 200


def test_only_the_customer(api, waiting, texts, set_settings) -> None:
    from catalog.tests.factories import make_user

    stranger = make_user("customer")

    assert confirm(api, stranger, waiting, code_in(texts[0])).status_code == 404
    assert (
        api(stranger).post(f"/api/orders/{waiting.pk}/resend-code").status_code == 404
    )


def test_the_shop_does_not_see_it_until_confirmed(
    api, merchant, buyer, waiting, texts
) -> None:
    from orders.transitions import TransitionError, transition

    board = api(merchant).get("/api/merchant/orders").json()
    assert waiting.pk not in [row["id"] for row in board]
    assert api(merchant).get(f"/api/merchant/orders/{waiting.pk}").status_code == 404
    with pytest.raises(TransitionError) as refused:
        transition(order_id=waiting.pk, to="accepted", by=merchant)
    assert refused.value.code == "needs_confirmation"

    confirm(api, buyer, waiting, code_in(texts[0]))

    board = api(merchant).get("/api/merchant/orders").json()
    assert waiting.pk in [row["id"] for row in board]
    order, changed = transition(order_id=waiting.pk, to="accepted", by=merchant)
    assert changed


def test_no_code_in_time_cancels_for_free(waiting) -> None:
    from cash.models import CashRecord
    from orders.tasks import order_code_expired

    assert order_code_expired(waiting.pk, now=timezone.now()) == "new"

    later = timezone.now() + timedelta(minutes=6)
    assert order_code_expired(waiting.pk, now=later) == "cancelled"
    waiting.refresh_from_db()
    assert waiting.status_history.last().reason.startswith("Not confirmed")
    assert not CashRecord.objects.filter(order=waiting).exists()


def test_a_confirmed_order_is_left_alone(api, buyer, waiting, texts) -> None:
    from orders.tasks import order_code_expired

    confirm(api, buyer, waiting, code_in(texts[0]))

    later = timezone.now() + timedelta(minutes=6)
    assert order_code_expired(waiting.pk, now=later) == "new"


def test_the_order_shows_its_deadline(api, buyer, waiting) -> None:
    body = api(buyer).get(f"/api/orders/{waiting.pk}").json()

    assert body["confirmed_at"] is None
    assert body["confirm_by"] is not None
    assert body["resend_after"] is not None


def test_unusual_only_flags_for_the_shop(
    api, merchant, buyer, place, texts, set_settings
) -> None:
    from orders.models import Order
    from orders.transitions import transition

    set_settings(unusual_item_quantity=10, unusual_orders_per_hour=99)
    order, _ = place(customer=buyer, confirmed=False)

    Order.objects.filter(pk=order.pk).update(unusual=True)
    confirm(api, buyer, order, code_in(texts[-1]))

    row = next(
        r
        for r in api(merchant).get("/api/merchant/orders").json()
        if r["id"] == order.pk
    )
    assert row["unusual"] is True
    _, changed = transition(order_id=order.pk, to="accepted", by=merchant)
    assert changed


def test_settings_replace_the_unusual_timer(set_settings) -> None:
    from settings_store.descriptions import DESCRIPTIONS
    from settings_store.models import Setting

    assert Setting.objects.filter(key="order_code_minutes").exists()
    assert not Setting.objects.filter(key="unusual_confirm_minutes").exists()
    assert "order_code_minutes" in DESCRIPTIONS
    assert "unusual_confirm_minutes" not in DESCRIPTIONS


def test_resend_is_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/orders/{id}/resend-code"]["POST"] is not None

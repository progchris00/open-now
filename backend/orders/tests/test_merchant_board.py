"""The merchant's orders board: list, details, Preparing and Ready (S2-17.1).

Rules:
- GET /api/merchant/orders lists the shop's orders that need the shop
  (New, Accepted, Preparing, Ready) and today's finished ones, newest first.
- GET /api/merchant/orders/{id} shows one order with its items and the
  delivery details. The customer's number shows only while the order is
  active at the shop, so the shop can call (S2-14) or about a change.
- Accepted -> Preparing -> Ready. Ready starts the rider offers (S3-09).
  Each move is audited and recorded in the history; repeating it is safe.
- Another shop's order (or a missing one) is 403 everywhere.
"""

from __future__ import annotations

import pytest


def url(order_id: int, action: str = "") -> str:
    base = f"/api/merchant/orders/{order_id}"
    return f"{base}/{action}" if action else base


@pytest.fixture
def accepted(api, merchant, new_order):
    assert api(merchant).post(url(new_order.pk, "accept")).status_code == 200
    new_order.refresh_from_db()
    return new_order


def test_board_lists_the_shops_orders(api, merchant, new_order) -> None:
    response = api(merchant).get("/api/merchant/orders")

    assert response.status_code == 200
    rows = response.json()
    assert [row["id"] for row in rows] == [new_order.pk]
    assert rows[0]["status"] == "new"
    assert rows[0]["items"][0]["name"] == "Chicken adobo"
    assert "accept_deadline" in rows[0]


def test_board_hides_other_shops_orders(api, other_merchant, new_order) -> None:
    assert api(other_merchant).get("/api/merchant/orders").json() == []


def test_detail_shows_the_number_while_active(api, merchant, new_order) -> None:
    from orders.models import Order

    Order.objects.filter(pk=new_order.pk).update(customer_mobile="+639171234567")

    body = api(merchant).get(url(new_order.pk)).json()
    assert body["customer_mobile"] == "+639171234567"
    assert body["landmark"] == new_order.landmark

    Order.objects.filter(pk=new_order.pk).update(status="delivered")
    assert api(merchant).get(url(new_order.pk)).json()["customer_mobile"] is None


def test_other_shop_detail_is_403(api, other_merchant, new_order) -> None:
    assert api(other_merchant).get(url(new_order.pk)).status_code == 403


def test_preparing_then_ready(api, merchant, accepted) -> None:
    from audit.models import AuditLog
    from orders.models import OrderStatusHistory

    preparing = api(merchant).post(url(accepted.pk, "preparing"))
    assert preparing.status_code == 200, preparing.content
    assert preparing.json()["status"] == "preparing"

    ready = api(merchant).post(url(accepted.pk, "ready"))
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"

    statuses = list(
        OrderStatusHistory.objects.filter(order=accepted).values_list(
            "status", flat=True
        )
    )
    assert statuses == ["new", "accepted", "preparing", "ready"]
    assert AuditLog.objects.filter(
        what="order.ready", target_id=str(accepted.pk)
    ).exists()


def test_ready_starts_the_rider_offers(api, merchant, accepted, monkeypatch) -> None:
    from django.test import TestCase

    from orders import notify

    seen = []
    monkeypatch.setattr(notify, "order_status_changed", lambda *args: seen.append(args))
    api(merchant).post(url(accepted.pk, "preparing"))
    with TestCase.captureOnCommitCallbacks(execute=True):
        api(merchant).post(url(accepted.pk, "ready"))

    assert (accepted.pk, "ready") in seen


def test_repeating_a_move_is_safe(api, merchant, accepted) -> None:
    from orders.models import OrderStatusHistory

    api(merchant).post(url(accepted.pk, "preparing"))
    again = api(merchant).post(url(accepted.pk, "preparing"))

    assert again.status_code == 200
    assert (
        OrderStatusHistory.objects.filter(order=accepted, status="preparing").count()
        == 1
    )


def test_cannot_skip_accept(api, merchant, new_order) -> None:
    response = api(merchant).post(url(new_order.pk, "preparing"))

    assert response.status_code == 409
    assert response.json()["code"] == "not_allowed"


def test_cannot_go_back(api, merchant, accepted) -> None:
    api(merchant).post(url(accepted.pk, "preparing"))
    api(merchant).post(url(accepted.pk, "ready"))

    assert api(merchant).post(url(accepted.pk, "preparing")).status_code == 409


def test_other_shop_cannot_move_the_order(api, other_merchant, accepted) -> None:
    assert api(other_merchant).post(url(accepted.pk, "preparing")).status_code == 403


def test_board_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/merchant/orders"]["GET"] is not None
    assert schema["/api/merchant/orders/{id}/ready"]["POST"] is not None


def test_board_says_whether_the_rider_paid(api, merchant, accepted) -> None:
    from cash.models import CashRecord

    row = api(merchant).get(url(accepted.pk)).json()
    assert row["rider_paid"] is False
    assert row["cash_issue"] == ""

    CashRecord.objects.create(
        order=accepted,
        type="shop_payout",
        amount=accepted.total - accepted.delivery_fee,
        from_party="rider",
        to_party="shop",
    )
    assert api(merchant).get(url(accepted.pk)).json()["rider_paid"] is True


def test_board_keeps_failed_orders_until_returned(api, merchant, new_order) -> None:
    from datetime import timedelta

    from django.utils import timezone

    from orders.models import Order

    Order.objects.filter(pk=new_order.pk).update(
        status="failed", created_at=timezone.now() - timedelta(days=2)
    )
    ids = [row["id"] for row in api(merchant).get("/api/merchant/orders").json()]
    assert new_order.pk in ids

    Order.objects.filter(pk=new_order.pk).update(returned_at=timezone.now())
    ids = [row["id"] for row in api(merchant).get("/api/merchant/orders").json()]
    assert new_order.pk not in ids

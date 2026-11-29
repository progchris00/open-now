"""Pick up, pay the shop, deliver, collect and mark Delivered
(S3-11.1, S3-12.1, S3-13.1, S3-14.1; plan 8.2).

The sample order: items 535, delivery 59, service fee 5, total 599; the
customer pays with 1,000.
- At pickup the rider pays the shop items + fee = 540 (a cash record rider
  -> shop); the rider's cash goes down by 540.
- The shop confirms Received: the order is With rider. Or the shop reports
  a cash problem, which goes to the admins and keeps the order at the shop.
- At the door the rider collects 1,000 and gives 401 change (two cash
  records); the rider's cash goes up by 599: started with 1,000, ends with
  1,059. Short on cash is refused: never marked paid.
- Only after collecting can the rider mark it Delivered.
- Cash records are never edited; every step is audited.
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

from .conftest import make_product, make_shop, make_user


@pytest.fixture
def flow(api, area, food, set_settings):
    """A Ready order of the sample amounts, taken by a rider with 1,000."""
    from django.contrib.gis.geos import Point

    from orders.models import Order
    from orders.services import CartLine, place_order
    from orders.transitions import transition
    from riders.dispatch import assign_rider
    from riders.models import Rider

    set_settings(service_fee_per_order=5, delivery_base_fee=59, delivery_per_km=0)
    shop = make_shop(area, food)
    product = make_product(shop, "Adobo", "535.00")
    order, _ = place_order(
        customer=make_user("customer"),
        lines=[CartLine(product_id=product.pk, quantity=1)],
        distance_km=Decimal("0"),
        bill=Decimal("1000.00"),
        payment_method="cod",
        idempotency_key=uuid4().hex,
    )
    for status in ("accepted", "preparing", "ready"):
        transition(order_id=order.pk, to=status, by=shop.owner)
    rider = Rider.objects.create(
        user=make_user("rider"),
        area=area,
        status="approved",
        online=True,
        cash_on_hand=Decimal("1000.00"),
        location=Point(area.center.x, area.center.y, srid=4326),
    )
    assign_rider(order.pk, rider, by=make_user("admin"))
    order = Order.objects.get(pk=order.pk)
    assert order.total == Decimal("599.00")
    return {"order": order, "rider": rider, "shop": shop, "api": api}


def rider_post(flow, action, body=None):
    return flow["api"](flow["rider"].user).post(
        f"/api/rider/orders/{flow['order'].pk}/{action}", body or {}, format="json"
    )


def shop_post(flow, action, body=None):
    return flow["api"](flow["shop"].owner).post(
        f"/api/merchant/orders/{flow['order'].pk}/{action}", body or {}, format="json"
    )


def cash_lines(order):
    from cash.models import CashRecord

    return [
        (r.type, r.from_party, r.to_party, r.amount)
        for r in CashRecord.objects.filter(order=order)
    ]


def test_full_order_follows_the_sample_cash_flow(flow) -> None:
    from cash.math import summarize_balances

    order, rider = flow["order"], flow["rider"]

    paid = rider_post(flow, "pickup")
    assert paid.status_code == 200, paid.content
    assert paid.json()["pickup_amount"] == "540.00"
    rider.refresh_from_db()
    assert rider.cash_on_hand == Decimal("460.00")

    received = shop_post(flow, "received")
    assert received.status_code == 200, received.content
    order.refresh_from_db()
    assert order.status == "with_rider"

    collected = rider_post(flow, "collect", {"amount_received": "1000.00"})
    assert collected.status_code == 200, collected.content
    assert collected.json()["change"] == "401.00"

    delivered = rider_post(flow, "delivered")
    assert delivered.status_code == 200, delivered.content
    order.refresh_from_db()
    rider.refresh_from_db()
    assert order.status == "delivered"
    assert rider.cash_on_hand == Decimal("1059.00")

    lines = cash_lines(order)
    assert lines == [
        ("shop_payout", "rider", "shop", Decimal("540.00")),
        ("customer_payment", "customer", "rider", Decimal("1000.00")),
        ("change", "rider", "customer", Decimal("401.00")),
    ]
    balances = summarize_balances([(f, t, a) for _, f, t, a in lines])
    assert balances == {
        "customer": Decimal("-599.00"),
        "rider": Decimal("59.00"),
        "shop": Decimal("540.00"),
    }


def test_pickup_is_recorded_once(flow) -> None:
    rider_post(flow, "pickup")
    again = rider_post(flow, "pickup")

    assert again.status_code == 200
    assert len(cash_lines(flow["order"])) == 1


def test_shop_cannot_confirm_before_the_rider_pays(flow) -> None:
    response = shop_post(flow, "received")

    assert response.status_code == 409
    assert response.json()["code"] == "not_paid"


def test_shop_reports_a_cash_problem(flow) -> None:
    from audit.models import AuditLog

    rider_post(flow, "pickup")
    response = shop_post(flow, "cash-issue", {"reason": "Rider paid 500 only"})

    assert response.status_code == 200, response.content
    order = flow["order"]
    order.refresh_from_db()
    assert order.status == "ready" and order.cash_issue == "Rider paid 500 only"
    assert AuditLog.objects.filter(
        what="order.cash_issue", target_id=str(order.pk)
    ).exists()


def test_short_on_cash_is_never_marked_paid(flow) -> None:
    rider_post(flow, "pickup")
    shop_post(flow, "received")

    response = rider_post(flow, "collect", {"amount_received": "500.00"})

    assert response.status_code == 409
    assert response.json()["code"] == "short"
    assert len(cash_lines(flow["order"])) == 1


def test_exact_cash_has_no_change_record(flow) -> None:
    rider_post(flow, "pickup")
    shop_post(flow, "received")

    response = rider_post(flow, "collect", {"amount_received": "599.00"})

    assert response.json()["change"] == "0.00"
    assert [line[0] for line in cash_lines(flow["order"])] == [
        "shop_payout",
        "customer_payment",
    ]


def test_cannot_mark_delivered_before_collecting(flow) -> None:
    rider_post(flow, "pickup")
    shop_post(flow, "received")

    response = rider_post(flow, "delivered")
    assert response.status_code == 409
    assert response.json()["code"] == "not_collected"


def test_cannot_collect_before_the_shop_hands_over(flow) -> None:
    rider_post(flow, "pickup")

    response = rider_post(flow, "collect", {"amount_received": "1000.00"})
    assert response.status_code == 409


def test_another_rider_gets_404(flow, area) -> None:
    from riders.models import Rider

    other = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", online=True
    )
    response = flow["api"](other.user).post(
        f"/api/rider/orders/{flow['order'].pk}/pickup"
    )

    assert response.status_code == 404


def test_task_shows_the_customer_only_while_active(flow) -> None:
    from orders.models import Order

    Order.objects.filter(pk=flow["order"].pk).update(customer_mobile="+639171234567")
    task = flow["api"](flow["rider"].user).get("/api/rider/task").json()
    assert task["order"]["customer_mobile"] == "+639171234567"

    rider_post(flow, "pickup")
    shop_post(flow, "received")
    rider_post(flow, "collect", {"amount_received": "1000.00"})
    rider_post(flow, "delivered")

    assert flow["api"](flow["rider"].user).get("/api/rider/task").json() == {
        "order": None
    }


def test_delivery_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/rider/orders/{id}/collect"]["POST"] is not None
    assert schema["/api/merchant/orders/{id}/received"]["POST"] is not None

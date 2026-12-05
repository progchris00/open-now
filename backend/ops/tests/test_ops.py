"""Running the pilot: dashboard, inbox, order lookup, today's shops and the
area pause (S3-18.1, S3-20.1, S4-07.1).

Rules:
- GET /api/admin/dashboard: today's tiles (orders, delivered, open orders,
  riders online) and the inbox of everything needing an admin: shops and
  riders waiting for approval, orders no rider took, cash problems and
  bills unpaid past their due date.
- GET /api/admin/orders?q= finds orders by number, shop or customer number;
  GET /api/admin/orders/{id} shows the full timeline: statuses, cash
  records, offers and audit entries.
- GET /api/admin/shops-today?area= lists each shop with today's check-in
  answer (the private reason too) and whether it is open now.
- POST /api/admin/areas/{id}/pause pauses or resumes an area with a reason
  customers see; ordering stops at once. Audited.
- Admins only.
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def make_order(shop, status="new", **extra):
    from orders.models import Order, OrderStatusHistory

    order = Order.objects.create(
        customer=make_user("customer"),
        shop=shop,
        status=status,
        items_total=Decimal("100.00"),
        delivery_fee=Decimal("40.00"),
        service_fee=Decimal("5.00"),
        discount=Decimal("0"),
        total=Decimal("145.00"),
        bill=Decimal("200.00"),
        change=Decimal("55.00"),
        customer_mobile="+639171234567",
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
        **extra,
    )
    OrderStatusHistory.objects.create(order=order, status="new")
    return order


def test_dashboard_tiles_and_inbox(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    waiting = make_shop(area, food, status="pending", name="Waiting shop")
    make_order(shop)
    make_order(shop, status="delivered")
    stuck = make_order(shop, status="ready", needs_dispatch=True)
    cash = make_order(shop, status="ready", cash_issue="Paid 500 only")

    body = api(admin).get("/api/admin/dashboard").json()

    assert body["tiles"]["orders_today"] >= 4
    assert body["tiles"]["delivered_today"] >= 1
    kinds = {(item["kind"], item["id"]) for item in body["inbox"]}
    assert ("shop_approval", waiting.pk) in kinds
    assert ("needs_rider", stuck.pk) in kinds
    assert ("cash_problem", cash.pk) in kinds


def test_order_lookup_by_number_shop_or_customer(api, admin, area, food) -> None:
    shop = make_shop(area, food, name=f"Findme {uuid4().hex[:4]}")
    order = make_order(shop)

    by_id = api(admin).get(f"/api/admin/orders?q={order.pk}").json()
    by_shop = api(admin).get(f"/api/admin/orders?q={shop.name}").json()
    by_mobile = api(admin).get("/api/admin/orders?q=9171234567").json()

    assert order.pk in [o["id"] for o in by_id]
    assert order.pk in [o["id"] for o in by_shop]
    assert order.pk in [o["id"] for o in by_mobile]


def test_order_timeline(api, admin, area, food) -> None:
    from cash.services import record_cash

    shop = make_shop(area, food)
    order = make_order(shop, status="ready")
    record_cash(
        order=order,
        type="shop_payout",
        amount=Decimal("105.00"),
        from_party="rider",
        to_party="shop",
        created_by=admin,
    )

    body = api(admin).get(f"/api/admin/orders/{order.pk}").json()

    assert body["id"] == order.pk
    assert [h["status"] for h in body["history"]] == ["new"]
    assert body["cash"][0]["type"] == "shop_payout"
    assert "offers" in body and "audit" in body
    assert body["customer_mobile"] == "+639171234567"


def test_order_timeline_lists_the_audit(api, admin, area, food) -> None:
    """Regression: the timeline crashed on any audit row (wrong field name)."""
    from audit.log import record

    order = make_order(make_shop(area, food), status="ready")
    record(who=admin, what="order.note", target=order, after={"x": 1})

    reply = api(admin).get(f"/api/admin/orders/{order.pk}")

    assert reply.status_code == 200
    assert reply.json()["audit"][-1]["what"] == "order.note"
    assert reply.json()["audit"][-1]["when"]


def test_shops_today(api, admin, area, food) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn

    open_shop = make_shop(area, food, name="Open one")
    closed = make_shop(area, food, name="Closed one")
    DailyCheckIn.objects.create(
        shop=closed,
        date=local_now().date(),
        answer="closed",
        private_reason="sick",
        customer_message="Back tomorrow",
    )

    rows = {
        r["id"]: r
        for r in api(admin).get(f"/api/admin/shops-today?area={area.pk}").json()
    }

    assert (
        rows[open_shop.pk]["answer"] is None and rows[open_shop.pk]["is_open"] is True
    )
    assert rows[closed.pk]["answer"] == "closed" and rows[closed.pk]["reason"] == "sick"


def test_area_pause_stops_ordering_and_is_audited(api, admin, area, food) -> None:
    from audit.models import AuditLog

    shop = make_shop(area, food)
    response = api(admin).post(
        f"/api/admin/areas/{area.pk}/pause",
        {"paused": True, "reason": "Typhoon signal 2"},
        format="json",
    )

    assert response.status_code == 200, response.content
    listed = api().get(f"/api/shops?area={area.pk}").json()
    assert listed["area"]["paused"] is True
    assert all(not s["can_order"] for s in listed["shops"] if s["id"] == shop.pk)
    assert AuditLog.objects.filter(what="area.paused", target_id=str(area.pk)).exists()

    resumed = api(admin).post(
        f"/api/admin/areas/{area.pk}/pause",
        {"paused": False, "reason": ""},
        format="json",
    )
    assert resumed.json()["paused"] is False


def test_pause_needs_a_reason(api, admin, area) -> None:
    response = api(admin).post(
        f"/api/admin/areas/{area.pk}/pause",
        {"paused": True, "reason": ""},
        format="json",
    )
    assert response.status_code == 400


@pytest.mark.parametrize(
    "url", ["/api/admin/dashboard", "/api/admin/orders", "/api/admin/shops-today"]
)
@pytest.mark.parametrize("role", ["customer", "merchant", "rider"])
def test_admins_only(api, set_settings, role, url) -> None:
    assert api(make_user(role)).get(url).status_code == 403

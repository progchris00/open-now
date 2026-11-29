"""Problems, complaints, blocks and service inquiries
(S4-11.1, S4-12.1, S2-18.1).

Rules (plan 6.1, 6.6, 8.3):
- A customer reports a problem with their own order (wrong item, missing
  item, late, rider, other) with details; cash refunds are handed back in
  person, so a report never moves money.
- Anyone with an order texted to their number can report "I didn't place
  this order"; it is a complaint the admins review first.
- Admins list complaints, resolve them with a resolution, and block a
  number after review; a blocked number cannot place cash-on-delivery
  orders until unblocked. A number that refused at the door is held for
  review the same way.
- Customers send a service business an inquiry (no booking or payment);
  the business sees it and replies by call or SMS. Public, with a number.
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


def make_order(shop, customer, status="delivered"):
    from orders.models import Order

    return Order.objects.create(
        customer=customer,
        shop=shop,
        status=status,
        items_total=Decimal("100.00"),
        delivery_fee=Decimal("40.00"),
        service_fee=Decimal("5.00"),
        discount=Decimal("0"),
        total=Decimal("145.00"),
        bill=Decimal("200.00"),
        change=Decimal("55.00"),
        customer_mobile=customer.account.mobile,
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )


@pytest.fixture
def order(area, food, customer):
    return make_order(make_shop(area, food), customer)


def test_customer_reports_a_problem(api, customer, order) -> None:
    from audit.models import AuditLog

    response = api(customer).post(
        "/api/complaints",
        {"order": order.pk, "type": "missing_item", "details": "No rice in the bag"},
        format="json",
    )

    assert response.status_code == 201, response.content
    assert response.json()["status"] == "open"
    assert AuditLog.objects.filter(what="complaint.created").exists()


def test_only_for_own_orders(api, order, set_settings) -> None:
    response = api(make_user("customer")).post(
        "/api/complaints",
        {"order": order.pk, "type": "late", "details": "Very late"},
        format="json",
    )
    assert response.status_code == 400


def test_i_did_not_place_this_order(api, order) -> None:
    response = api().post(
        "/api/complaints/not-mine",
        {"order": order.pk, "mobile": order.customer_mobile, "details": "Not me"},
        format="json",
    )

    assert response.status_code == 201, response.content
    assert response.json()["type"] == "not_my_order"


def test_not_mine_needs_the_texted_number(api, order) -> None:
    response = api().post(
        "/api/complaints/not-mine",
        {"order": order.pk, "mobile": "09179999999", "details": "x"},
        format="json",
    )
    assert response.status_code == 400


def test_admin_resolves_and_blocks(api, customer, order) -> None:
    from audit.models import AuditLog

    admin = make_user("admin")
    complaint = (
        api(customer)
        .post(
            "/api/complaints",
            {"order": order.pk, "type": "other", "details": "Prank"},
            format="json",
        )
        .json()
    )

    listed = api(admin).get("/api/admin/complaints").json()
    assert complaint["id"] in [row["id"] for row in listed]

    resolved = api(admin).post(
        f"/api/admin/complaints/{complaint['id']}/resolve",
        {"resolution": "Refunded in person by the coordinator"},
        format="json",
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"

    blocked = api(admin).post(
        "/api/admin/blocks",
        {"mobile": customer.account.mobile, "reason": "Repeat prank orders"},
        format="json",
    )
    assert blocked.status_code == 201
    assert AuditLog.objects.filter(what="number.blocked").exists()


def test_blocked_number_cannot_order(customer, area, food, set_settings) -> None:
    from catalog.tests.factories import make_product
    from orders.services import CartLine, PlacementError, place_order
    from support.models import BlockedNumber

    shop = make_shop(area, food)
    product = make_product(shop, "Adobo", "100.00")
    BlockedNumber.objects.create(
        mobile=customer.account.mobile, reason="Pranks", blocked_by=make_user("admin")
    )

    with pytest.raises(PlacementError) as refused:
        place_order(
            customer=customer,
            lines=[CartLine(product_id=product.pk, quantity=1)],
            distance_km=Decimal("1"),
            bill=Decimal("500.00"),
            payment_method="cod",
            idempotency_key=uuid4().hex,
        )
    assert refused.value.field == "blocked"


def test_refused_at_the_door_is_held_for_review(customer, order) -> None:
    from support.models import BlockedNumber
    from support.services import hold_after_refusal

    hold_after_refusal(order)

    held = BlockedNumber.objects.get(mobile=customer.account.mobile)
    assert held.active and "refused" in held.reason


def test_unblock(api, customer, set_settings) -> None:
    from support.models import BlockedNumber

    admin = make_user("admin")
    block = BlockedNumber.objects.create(
        mobile=customer.account.mobile, reason="x", blocked_by=admin
    )

    response = api(admin).post(f"/api/admin/blocks/{block.pk}/unblock")

    assert response.status_code == 200
    block.refresh_from_db()
    assert block.active is False


def test_service_inquiry(api, area, set_settings) -> None:
    from catalog.models import Category

    services, _ = Category.objects.get_or_create(
        slug="services", defaults={"name": "Services", "kind": "service"}
    )
    barber = make_shop(area, services, name="Barber")

    response = api().post(
        "/api/inquiries",
        {
            "shop": barber.pk,
            "name": "Juan",
            "mobile": "09171234567",
            "message": "Open on Sunday?",
        },
        format="json",
    )

    assert response.status_code == 201, response.content
    inbox = api(barber.owner).get("/api/merchant/inquiries").json()
    assert inbox[0]["message"] == "Open on Sunday?"
    assert inbox[0]["mobile"] == "+639171234567"


def test_inquiries_only_for_service_businesses(api, area, food, set_settings) -> None:
    shop = make_shop(area, food)

    response = api().post(
        "/api/inquiries",
        {"shop": shop.pk, "name": "Juan", "mobile": "09171234567", "message": "Hi"},
        format="json",
    )
    assert response.status_code == 400


@pytest.mark.parametrize("url", ["/api/admin/complaints", "/api/admin/blocks"])
def test_admins_only(api, customer, url) -> None:
    assert api(customer).get(url).status_code == 403

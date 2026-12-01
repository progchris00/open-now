"""Shop sends a change when an item runs out (S3-03.1).

- POST /api/merchant/orders/{id}/changes (the shop, only while Accepted):
  an item is unavailable, optionally with a replacement product from the
  same shop that is available. The order waits: preparing is refused while
  a change is pending.
- POST /api/orders/{id}/changes/{cid}/approve (the customer): the
  replacement takes the item's place (or the item is removed when none was
  offered) and the totals are worked out again.
- POST /api/orders/{id}/changes/{cid}/decline (the customer): the item is
  removed; with cancel=true, or when nothing would be left, the order is
  cancelled for free.
- Only the shop or the customer; everyone else 403 (or 404 for another's
  order). Audited; a cancel writes the status history.
"""

from __future__ import annotations

from decimal import Decimal

import pytest


@pytest.fixture
def buyer(set_settings):
    from catalog.tests.factories import make_user

    return make_user("customer")


@pytest.fixture
def accepted(place, buyer, merchant):
    """The sample order (adobo 250 x 1, rice 95 x 3; total 599, bill 1000),
    accepted by the shop."""
    from orders.transitions import transition

    order, _ = place(customer=buyer)
    order, _ = transition(order_id=order.pk, to="accepted", by=merchant)
    return order


@pytest.fixture
def java_rice(shop):
    from catalog.tests.factories import make_product

    return make_product(shop, "Java rice", "80.00")


def rice(order):
    return order.items.get(name="Garlic rice")


def send_change(api, merchant, order, **body):
    return api(merchant).post(
        f"/api/merchant/orders/{order.pk}/changes", body, format="json"
    )


def test_change_requires_customer_approval(
    api, merchant, buyer, accepted, java_rice
) -> None:
    from orders.transitions import TransitionError, transition

    response = send_change(
        api,
        merchant,
        accepted,
        item=rice(accepted).pk,
        replacement=java_rice.pk,
        note="Out of garlic rice",
    )

    assert response.status_code == 201, response.content
    assert response.json()["status"] == "pending"
    accepted.refresh_from_db()
    assert accepted.total == Decimal("599.00")
    with pytest.raises(TransitionError) as refused:
        transition(order_id=accepted.pk, to="preparing", by=merchant)
    assert refused.value.code == "change_pending"

    shown = api(buyer).get(f"/api/orders/{accepted.pk}").json()
    assert shown["changes"][0]["replacement_name"] == "Java rice"
    assert shown["changes"][0]["item_name"] == "Garlic rice"


def test_totals_recalculated(api, merchant, buyer, accepted, java_rice) -> None:
    from audit.models import AuditLog
    from orders.transitions import transition

    change = send_change(
        api, merchant, accepted, item=rice(accepted).pk, replacement=java_rice.pk
    ).json()

    response = api(buyer).post(
        f"/api/orders/{accepted.pk}/changes/{change['id']}/approve"
    )

    assert response.status_code == 200, response.content
    body = response.json()
    assert body["items_total"] == "490.00"
    assert body["total"] == "554.00"
    assert body["change"] == "446.00"
    assert [item["name"] for item in body["items"]] == ["Chicken adobo", "Java rice"]
    assert AuditLog.objects.filter(what="order.change_approved").exists()
    order, changed = transition(order_id=accepted.pk, to="preparing", by=merchant)
    assert changed


def test_decline_removes_item(api, merchant, buyer, accepted, java_rice) -> None:
    change = send_change(
        api, merchant, accepted, item=rice(accepted).pk, replacement=java_rice.pk
    ).json()

    body = (
        api(buyer)
        .post(
            f"/api/orders/{accepted.pk}/changes/{change['id']}/decline",
            {},
            format="json",
        )
        .json()
    )

    assert [item["name"] for item in body["items"]] == ["Chicken adobo"]
    assert body["items_total"] == "250.00"
    assert body["total"] == "314.00"
    assert body["status"] == "accepted"


def test_decline_can_cancel_for_free(api, merchant, buyer, accepted) -> None:
    from cash.models import CashRecord

    change = send_change(api, merchant, accepted, item=rice(accepted).pk).json()

    body = (
        api(buyer)
        .post(
            f"/api/orders/{accepted.pk}/changes/{change['id']}/decline",
            {"cancel": True},
            format="json",
        )
        .json()
    )

    assert body["status"] == "cancelled"
    assert accepted.status_history.last().reason == "Cancelled after an item ran out."
    assert not CashRecord.objects.filter(order=accepted).exists()


def test_removing_the_last_item_cancels(api, merchant, buyer, accepted) -> None:
    for item in accepted.items.all():
        change = send_change(api, merchant, accepted, item=item.pk).json()
        body = (
            api(buyer)
            .post(f"/api/orders/{accepted.pk}/changes/{change['id']}/approve")
            .json()
        )

    assert body["status"] == "cancelled"


def test_unavailable_without_replacement_removes_on_approve(
    api, merchant, buyer, accepted
) -> None:
    change = send_change(api, merchant, accepted, item=rice(accepted).pk).json()

    body = (
        api(buyer)
        .post(f"/api/orders/{accepted.pk}/changes/{change['id']}/approve")
        .json()
    )

    assert [item["name"] for item in body["items"]] == ["Chicken adobo"]


def test_only_while_accepted(api, merchant, place, buyer) -> None:
    order, _ = place(customer=buyer)

    response = send_change(api, merchant, order, item=order.items.first().pk)

    assert response.status_code == 409


def test_replacement_from_the_same_shop_and_available(
    api, merchant, accepted, other_shop, shop
) -> None:
    from catalog.tests.factories import make_product

    elsewhere = make_product(other_shop, "Other rice", "50.00")
    sold_out = make_product(shop, "Brown rice", "60.00", available=False)

    for product in (elsewhere, sold_out):
        response = send_change(
            api, merchant, accepted, item=rice(accepted).pk, replacement=product.pk
        )
        assert response.status_code == 400


def test_one_pending_change_per_item(api, merchant, accepted) -> None:
    send_change(api, merchant, accepted, item=rice(accepted).pk)

    again = send_change(api, merchant, accepted, item=rice(accepted).pk)

    assert again.status_code == 409


def test_who_may_call(api, merchant, other_merchant, buyer, accepted) -> None:
    from catalog.tests.factories import make_user

    assert send_change(
        api, other_merchant, accepted, item=rice(accepted).pk
    ).status_code in (
        403,
        404,
    )
    change = send_change(api, merchant, accepted, item=rice(accepted).pk).json()
    url = f"/api/orders/{accepted.pk}/changes/{change['id']}/approve"
    # X1: the shop may also shop, but only the customer answers the change.
    assert api(merchant).post(url).status_code == 404
    assert api(make_user("customer")).post(url).status_code == 404
    assert api(buyer).post(url).status_code == 200
    assert api(buyer).post(url).status_code == 409


def test_changes_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/merchant/orders/{id}/changes"]["POST"] is not None
    assert schema["/api/orders/{id}/changes/{cid}/approve"]["POST"] is not None
    assert schema["/api/orders/{id}/changes/{cid}/decline"]["POST"] is not None


def test_items_carry_their_id_for_the_change_form(api, merchant, accepted) -> None:
    board = api(merchant).get(f"/api/merchant/orders/{accepted.pk}").json()

    assert {item["id"] for item in board["items"]} == set(
        accepted.items.values_list("pk", flat=True)
    )

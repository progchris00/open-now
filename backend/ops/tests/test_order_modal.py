"""UI9-3: the order detail carries who did each step and the receipt facts."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_steps_say_who_and_why(api, admin, area, food) -> None:
    from orders.models import OrderStatusHistory

    shop = make_shop(area, food, name="Kape")
    order = make_order(shop, status="rejected", customer_name="Ana Cruz")
    OrderStatusHistory.objects.create(
        order=order, status="rejected", reason="Out of rice", changed_by=shop.owner
    )

    body = api(admin).get(f"/api/admin/orders/{order.pk}").json()
    last = body["history"][-1]
    assert last["status"] == "rejected" and last["reason"] == "Out of rice"
    assert last["by_role"] == "shop"
    assert last["undo"] is False
    assert body["payment_method"] == "cod"
    assert body["shop_barangay"] == shop.barangay
    assert body["area_name"] == area.name
    assert (
        "rider_name" in body and "payment_reference" in body and "delivery_note" in body
    )


def test_system_steps_have_no_person(api, admin, area, food) -> None:
    from orders.models import OrderStatusHistory

    order = make_order(make_shop(area, food))
    OrderStatusHistory.objects.create(
        order=order, status="cancelled", reason="Not confirmed in time"
    )
    last = api(admin).get(f"/api/admin/orders/{order.pk}").json()["history"][-1]
    assert last["by_role"] == "system" and last["by_name"] == ""

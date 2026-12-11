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


def test_detail_carries_discount_and_proof_photos(api, admin, area, food) -> None:
    """UI11-4: the Senior/PWD ID and both proof photos, for the timeline."""
    from django.core.files.base import ContentFile

    from accounts.models import DiscountId
    from orders.models import Order
    from riders.models import DeliveryPhoto, PickupPhoto, Rider

    order = make_order(make_shop(area, food), status="delivered")
    card = DiscountId.objects.create(
        user=order.customer, kind="senior", name_on_id="Juan Dela Cruz"
    )
    Order.objects.filter(pk=order.pk).update(senior_pwd=True, discount_id_used=card)
    rider = Rider.objects.create(user=make_user("rider"), area=area, status="approved")
    for model in (PickupPhoto, DeliveryPhoto):
        photo = model(order=order, rider=rider)
        photo.image.save("x.jpg", ContentFile(b"x"), save=True)

    body = api(admin).get(f"/api/admin/orders/{order.pk}").json()
    assert body["senior_pwd"] is True
    assert body["discount_card"] == {
        "id": card.pk,
        "kind": "senior",
        "name_on_id": "Juan Dela Cruz",
    }
    assert body["has_pickup_photo"] is True and body["pickup_photo_at"]
    assert body["has_delivery_photo"] is True and body["delivery_photo_at"]


def test_no_discount_no_photos(api, admin, area, food) -> None:
    body = (
        api(admin)
        .get(f"/api/admin/orders/{make_order(make_shop(area, food)).pk}")
        .json()
    )
    assert body["discount_card"] is None
    assert body["has_delivery_photo"] is False and body["delivery_photo_at"] is None

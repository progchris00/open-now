"""UI11-3: proof-of-delivery photo.

POST /api/rider/orders/{id}/delivery-photo (own task, with the rider, an
image). Delivered is refused (409 delivery_photo_required) until it exists,
while the setting delivery_photo_required is on. Admins open it at a private
URL; an admin can mark an order delivered without it, with a reason.
"""

from __future__ import annotations

from . import test_pickup_photo as pickup
from .conftest import make_user
from .test_pickup_photo import photo

# The pickup tests' fixture: with the rider, after the shop confirmed the cash.
handed_over = pickup.handed_over


def at_door(flow, api):
    """Pickup photo taken and the cash collected: only Delivered is left."""
    order, rider = flow["order"], flow["rider"]
    api(rider.user).post(
        f"/api/rider/orders/{order.pk}/pickup-photo",
        {"photo": photo()},
        format="multipart",
    )
    reply = api(rider.user).post(
        f"/api/rider/orders/{order.pk}/collect",
        {"amount_received": "1000.00"},
        format="json",
    )
    assert reply.status_code == 200, reply.content
    return order, rider


def test_delivered_waits_for_the_delivery_photo(api, handed_over, set_settings) -> None:
    set_settings(delivery_photo_required=True)
    order, rider = at_door(handed_over, api)
    delivered = f"/api/rider/orders/{order.pk}/delivered"
    refused = api(rider.user).post(delivered)
    assert (
        refused.status_code == 409
        and refused.json()["code"] == "delivery_photo_required"
    )

    up = api(rider.user).post(
        f"/api/rider/orders/{order.pk}/delivery-photo",
        {"photo": photo()},
        format="multipart",
    )
    assert up.status_code == 200, up.content
    assert up.json()["has_delivery_photo"] is True
    assert api(rider.user).post(delivered).status_code == 200


def test_the_setting_can_turn_it_off(api, handed_over, set_settings) -> None:
    set_settings(delivery_photo_required=False)
    order, rider = at_door(handed_over, api)
    assert (
        api(rider.user).post(f"/api/rider/orders/{order.pk}/delivered").status_code
        == 200
    )


def test_private_admin_only_and_audited(api, handed_over, set_settings) -> None:
    from audit.models import AuditLog

    set_settings(delivery_photo_required=True)
    order, rider = at_door(handed_over, api)
    api(rider.user).post(
        f"/api/rider/orders/{order.pk}/delivery-photo",
        {"photo": photo()},
        format="multipart",
    )
    admin_url = f"/api/admin/orders/{order.pk}/delivery-photo"
    assert api(make_user("customer")).get(admin_url).status_code == 403
    assert api(make_user("admin")).get(admin_url).status_code == 200
    assert AuditLog.objects.filter(what="order.delivery_photo_viewed").exists()
    task = api(rider.user).get("/api/rider/task").json()["order"]
    assert (
        task["has_delivery_photo"] is True and task["delivery_photo_required"] is True
    )


def test_admin_can_mark_delivered_without_it_with_a_reason(
    api, handed_over, set_settings
) -> None:
    from audit.models import AuditLog

    set_settings(delivery_photo_required=True)
    order, _ = at_door(handed_over, api)
    admin = api(make_user("admin"))
    url = f"/api/admin/orders/{order.pk}/mark-delivered"
    assert admin.post(url, {"reason": ""}, format="json").status_code == 400
    reply = admin.post(url, {"reason": "Rider's camera is broken"}, format="json")
    assert reply.status_code == 200, reply.content
    order.refresh_from_db()
    assert order.status == "delivered"
    assert AuditLog.objects.filter(what="order.marked_delivered_by_admin").exists()

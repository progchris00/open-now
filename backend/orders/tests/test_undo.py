"""M9: the shop undoes an order step tapped by mistake, with a reason.

- POST /api/merchant/orders/{id}/undo {reason}: Preparing -> Accepted,
  Ready -> Preparing. Only within status_undo_minutes (2) of the step, never
  after a rider took the order or cash was recorded. The reason is required,
  kept on the history row (undo=True) and audited.
- Changing today's check-in answer needs a change_reason.
- Admin reports count undos per shop.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone


def url(order_id: int, action: str) -> str:
    return f"/api/merchant/orders/{order_id}/{action}"


@pytest.fixture
def preparing(api, merchant, new_order, set_settings):
    set_settings(status_undo_minutes=2)
    assert api(merchant).post(url(new_order.pk, "accept")).status_code == 200
    assert api(merchant).post(url(new_order.pk, "preparing")).status_code == 200
    return new_order


def undo(api, merchant, order, reason="Tapped by mistake"):
    return api(merchant).post(url(order.pk, "undo"), {"reason": reason}, format="json")


def test_undo_preparing_back_to_accepted(api, merchant, preparing) -> None:
    from audit.models import AuditLog
    from orders.models import Order, OrderStatusHistory

    reply = undo(api, merchant, preparing)

    assert reply.status_code == 200, reply.content
    assert Order.objects.get(pk=preparing.pk).status == "accepted"
    last = OrderStatusHistory.objects.filter(order=preparing).last()
    assert last.undo and last.reason == "Tapped by mistake"
    assert AuditLog.objects.filter(what="order.undone").exists()


def test_undo_ready_back_to_preparing(api, merchant, preparing) -> None:
    from orders.models import Order

    api(merchant).post(url(preparing.pk, "ready"))
    assert undo(api, merchant, preparing).status_code == 200
    assert Order.objects.get(pk=preparing.pk).status == "preparing"


def test_reason_is_required(api, merchant, preparing) -> None:
    reply = undo(api, merchant, preparing, reason="  ")
    assert reply.status_code == 400


def test_too_late(api, merchant, preparing) -> None:
    from orders.models import OrderStatusHistory

    OrderStatusHistory.objects.filter(order=preparing, status="preparing").update(
        changed_at=timezone.now() - timedelta(minutes=3)
    )
    reply = undo(api, merchant, preparing)
    assert reply.status_code == 409
    assert reply.json()["code"] == "undo_too_late"


def test_never_after_a_rider_took_it(api, merchant, preparing) -> None:
    from catalog.tests.factories import make_user
    from orders.models import Order
    from riders.models import Rider

    rider_user = make_user("rider")
    rider = Rider.objects.filter(user=rider_user).first() or Rider.objects.create(
        user=rider_user, status="approved", area=preparing.shop.area
    )
    Order.objects.filter(pk=preparing.pk).update(rider=rider)
    reply = undo(api, merchant, preparing)
    assert reply.status_code == 409
    assert reply.json()["code"] == "undo_not_allowed"


def test_nothing_to_undo_on_accepted(api, merchant, preparing) -> None:
    undo(api, merchant, preparing)
    reply = undo(api, merchant, preparing)
    assert reply.status_code == 409


def test_other_shops_cannot_undo(api, other_merchant, preparing) -> None:
    assert undo(api, other_merchant, preparing).status_code in (403, 404)


def test_report_counts_undos_per_shop(api, merchant, preparing) -> None:
    from catalog.tests.factories import make_user

    undo(api, merchant, preparing)
    today = timezone.localdate()
    body = (
        api(make_user("admin"))
        .get(f"/api/admin/reports?start={today}&end={today}")
        .json()
    )
    assert body["undos"] == [
        {"shop_id": preparing.shop_id, "shop": preparing.shop.name, "count": 1}
    ]

"""Cancelling orders (S2-16.1 accept timer, S3-05.1 customer cancel).

Rules:
- The accept timer fires accept_minutes after placing: an order still New
  is cancelled ("The shop did not accept in time") and the customer told.
- The customer cancels for free while the order is New or Accepted; once
  the shop starts preparing it is too late.
- A Ready order no rider took within no_rider_cancel_minutes can be
  cancelled for free too; pending offers are withdrawn.
- Once a rider has the order it can no longer be cancelled by the customer.
- Only the order's own customer can cancel; every cancel is in the history
  with who and why, and audited.
"""

from __future__ import annotations

from datetime import timedelta

REASON = {"reason": "Changed my mind"}


def cancel_url(order_id: int) -> str:
    return f"/api/orders/{order_id}/cancel"


def customer_client(api, order):
    from accounts.models import Account

    Account.objects.get_or_create(
        user=order.customer,
        defaults={"role": "customer", "mobile": "+639" + str(order.pk).zfill(9)[-9:]},
    )
    return api(order.customer)


def move(order, *statuses):
    from orders.transitions import transition

    for status in statuses:
        transition(order_id=order.pk, to=status, by=order.shop.owner)
    order.refresh_from_db()
    return order


def test_accept_timer_cancels_a_new_order(new_order, set_settings) -> None:
    from django.utils import timezone

    from orders.models import Order, OrderStatusHistory
    from orders.tasks import accept_timer_expired

    # C3: the accept timer runs from the customer's confirmation.
    Order.objects.filter(pk=new_order.pk).update(
        created_at=timezone.now() - timedelta(minutes=16),
        confirmed_at=timezone.now() - timedelta(minutes=16),
    )

    assert accept_timer_expired(new_order.pk) == "cancelled"
    last = OrderStatusHistory.objects.filter(order=new_order).last()
    assert last.status == "cancelled"
    assert last.reason == "The shop did not accept in time."


def test_accept_timer_leaves_accepted_orders(new_order) -> None:
    from orders.tasks import accept_timer_expired

    move(new_order, "accepted")

    assert accept_timer_expired(new_order.pk) == "accepted"


def test_accept_timer_waits_for_a_longer_setting(new_order, set_settings) -> None:
    from orders.tasks import accept_timer_expired

    set_settings(accept_minutes=60)

    assert accept_timer_expired(new_order.pk) == "new"


def test_customer_cancels_a_new_order(api, new_order) -> None:
    from audit.models import AuditLog

    response = customer_client(api, new_order).post(
        cancel_url(new_order.pk), {"reason": "Ordered by mistake"}, format="json"
    )

    assert response.status_code == 200, response.content
    assert response.json()["status"] == "cancelled"
    assert AuditLog.objects.filter(
        what="order.cancelled", target_id=str(new_order.pk)
    ).exists()


def test_customer_cancels_an_accepted_order(api, new_order) -> None:
    move(new_order, "accepted")

    response = customer_client(api, new_order).post(
        cancel_url(new_order.pk), REASON, format="json"
    )
    assert response.status_code == 200


def test_too_late_once_preparing(api, new_order) -> None:
    move(new_order, "accepted", "preparing")

    response = customer_client(api, new_order).post(
        cancel_url(new_order.pk), REASON, format="json"
    )

    assert response.status_code == 409
    assert response.json()["code"] == "too_late"


def test_free_cancel_when_no_rider_for_too_long(api, new_order, set_settings) -> None:
    from django.utils import timezone

    from orders.models import OrderStatusHistory

    set_settings(no_rider_cancel_minutes=30)
    move(new_order, "accepted", "preparing", "ready")
    client = customer_client(api, new_order)

    assert (
        client.post(cancel_url(new_order.pk), REASON, format="json").status_code == 409
    )

    OrderStatusHistory.objects.filter(order=new_order, status="ready").update(
        changed_at=timezone.now() - timedelta(minutes=31)
    )
    assert (
        client.post(cancel_url(new_order.pk), REASON, format="json").status_code == 200
    )


def test_never_once_a_rider_has_it(api, new_order, set_settings) -> None:
    from django.utils import timezone

    from catalog.tests.factories import make_user
    from orders.models import Order, OrderStatusHistory
    from riders.models import Rider

    set_settings(no_rider_cancel_minutes=0)
    move(new_order, "accepted", "preparing", "ready")
    rider = Rider.objects.create(
        user=make_user("rider"), area=new_order.shop.area, status="approved"
    )
    Order.objects.filter(pk=new_order.pk).update(rider=rider)
    OrderStatusHistory.objects.filter(order=new_order, status="ready").update(
        changed_at=timezone.now() - timedelta(minutes=5)
    )

    response = customer_client(api, new_order).post(
        cancel_url(new_order.pk), REASON, format="json"
    )
    assert response.status_code == 409


def test_someone_elses_order_is_404(api, new_order) -> None:
    from catalog.tests.factories import make_user

    response = api(make_user("customer")).post(
        cancel_url(new_order.pk), REASON, format="json"
    )
    assert response.status_code == 404


def test_cancel_info_on_the_order(api, new_order) -> None:
    body = customer_client(api, new_order).get(f"/api/orders/{new_order.pk}").json()

    assert body["can_cancel"] is True

"""Offer each order to one rider at a time (S3-09.1, plan 6.4), and assign a
rider by hand (S3-10.1).

    offer_next      the order is Ready (or the last offer was declined or
                    expired): offer it to the best rider left, or hand it to
                    the admins after offer_max_tries
    accept_offer    the offered rider takes it; the order row is locked, so
                    two riders can never take the same order
    decline_offer / expire_offer  move on to the next rider
    assign_rider    an admin picks the rider

The best rider is the nearest online, approved rider in the shop's area who
has enough cash to pay the shop and no other active order. Every limit is an
admin setting (offer_minutes, offer_max_tries).
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.contrib.gis.db.models.functions import Distance
from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone

from audit.log import record
from orders.models import Order
from settings_store.cache import get_setting

from .models import Offer, Rider

OFFER_TEMPLATE = "rider_offer"
# The statuses in which a rider is busy with an order; a failed delivery
# stays theirs until the shop takes the items back (S4-04).
ACTIVE_FOR_RIDER = (Order.Status.READY, Order.Status.WITH_RIDER)
RIDER_BUSY = Q(status__in=ACTIVE_FOR_RIDER) | Q(
    status=Order.Status.FAILED, returned_at__isnull=True
)


class OfferError(Exception):
    """code: not_yours | not_pending | expired | taken | busy | not_ready |
    not_approved | own_order"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def pickup_amount(order: Order) -> Decimal:
    """What the rider pays the shop at pickup: the items (after any
    discount) and the service fee. The rider keeps the delivery fee.
    P1: nothing for an online order, the customer already paid the shop."""
    if order.payment_method == Order.PaymentMethod.ONLINE:
        return Decimal("0")
    return order.total - order.delivery_fee


def door_amount(order: Order) -> Decimal:
    """What the customer pays the rider at the door (P1: only the delivery
    fee for an online order)."""
    return order.total - order.online_amount


def busy_rider_ids():
    return Order.objects.filter(RIDER_BUSY, rider__isnull=False).values("rider_id")


def candidates(order: Order):
    offered = Offer.objects.filter(order=order).values("rider_id")
    return (
        Rider.objects.filter(
            status=Rider.Status.APPROVED,
            online=True,
            area_id=order.shop.area_id,
            cash_on_hand__gte=pickup_amount(order),
        )
        .exclude(pk__in=offered)
        .exclude(pk__in=busy_rider_ids())
        # X1: a rider who ordered never delivers their own order.
        .exclude(user_id=order.customer_id)
        # A6: nor a shop's order to a rider who works at that shop.
        .exclude(user__shop_roles__shop=order.shop, user__shop_roles__active=True)
        .annotate(distance=Distance("location", order.shop.location))
        .order_by(F("distance").asc(nulls_last=True), "pk")
    )


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    # N1: the same news, in the app.
    from notifications.services import from_sms

    from_sms(to=to, message=message, event_key=event_key, template=template)
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=template, message=message
        ),
        robust=True,
    )


def _schedule_expiry(offer: Offer) -> None:
    from .tasks import offer_expired

    transaction.on_commit(
        lambda: offer_expired.apply_async(args=[offer.pk], eta=offer.expires_at),
        robust=True,
    )


def _to_admins(order: Order) -> None:
    if not order.needs_dispatch:
        order.needs_dispatch = True
        order.save(update_fields=["needs_dispatch"])
        record(who=None, what="order.needs_dispatch", target=order)


@transaction.atomic
def offer_next(order_id: int) -> Offer | None:
    """Offer the order to the next rider; None when it went to the admins
    (or needs no rider)."""
    order = Order.objects.select_for_update().select_related("shop").get(pk=order_id)
    if order.status != Order.Status.READY or order.rider_id is not None:
        return None
    pending = Offer.objects.filter(order=order, result=Offer.Result.PENDING).first()
    if pending is not None:
        return pending
    if Offer.objects.filter(order=order).count() >= int(get_setting("offer_max_tries")):
        _to_admins(order)
        return None

    rider = candidates(order).select_related("user__account").first()
    if rider is None:
        _to_admins(order)
        return None

    now = timezone.now()
    offer = Offer.objects.create(
        order=order,
        rider=rider,
        sent_at=now,
        expires_at=now + timedelta(minutes=int(get_setting("offer_minutes"))),
    )
    _schedule_expiry(offer)
    queue_sms(
        to=rider.user.account.mobile,
        message=(
            f"Openow: new delivery from {order.shop.name} ({order.shop.barangay}). "
            f"Cash needed ₱{pickup_amount(order):,.2f}, your fee "
            f"₱{order.delivery_fee:,.2f}. Open the app to accept."
        ),
        event_key=f"offer:{offer.pk}",
        template=OFFER_TEMPLATE,
    )
    return offer


def _answer(offer: Offer, result: str) -> None:
    offer.result = result
    offer.answered_at = timezone.now()
    offer.save(update_fields=["result", "answered_at"])


def _assign(order: Order, rider: Rider, *, by, how: str) -> None:
    order.rider = rider
    order.needs_dispatch = False
    order.save(update_fields=["rider", "needs_dispatch"])
    record(
        who=by,
        what="order.rider_assigned",
        target=order,
        after={"rider": rider.pk, "how": how},
    )
    # C5: the customer hears who is coming, once the assignment commits.
    from orders.tasks import rider_assigned_text

    order_id = order.pk
    transaction.on_commit(lambda: rider_assigned_text.delay(order_id), robust=True)


@transaction.atomic
def accept_offer(offer: Offer, rider: Rider) -> Order:
    order = Order.objects.select_for_update().get(pk=offer.order_id)
    offer = Offer.objects.select_for_update().get(pk=offer.pk)
    if offer.rider_id != rider.pk:
        raise OfferError("not_yours", "This offer is for another rider.")
    if offer.result != Offer.Result.PENDING:
        raise OfferError("not_pending", "This offer was already answered.")
    # UI78: a rider back in review (or paused) can't take an order.
    if Rider.objects.filter(pk=rider.pk).values_list("status", flat=True).first() != (
        Rider.Status.APPROVED
    ):
        raise OfferError("not_approved", "Only approved riders can take orders.")
    if timezone.now() >= offer.expires_at:
        raise OfferError("expired", "The time to accept has passed.")
    if order.rider_id is not None:
        raise OfferError("taken", "Another rider has this order.")
    if busy_rider_ids().filter(rider_id=rider.pk).exists():
        raise OfferError("busy", "Finish your current order first.")

    _answer(offer, Offer.Result.ACCEPTED)
    _assign(order, rider, by=rider.user, how="offer")
    return order


def decline_offer(offer: Offer, rider: Rider) -> Offer | None:
    with transaction.atomic():
        offer = Offer.objects.select_for_update().get(pk=offer.pk)
        if offer.rider_id != rider.pk:
            raise OfferError("not_yours", "This offer is for another rider.")
        if offer.result != Offer.Result.PENDING:
            raise OfferError("not_pending", "This offer was already answered.")
        _answer(offer, Offer.Result.DECLINED)
    return offer_next(offer.order_id)


def expire_offer(offer_id: int) -> Offer | None:
    """Run at the offer's expiry: move on if the rider never answered."""
    with transaction.atomic():
        offer = Offer.objects.select_for_update().filter(pk=offer_id).first()
        if (
            offer is None
            or offer.result != Offer.Result.PENDING
            or timezone.now() < offer.expires_at
        ):
            return None
        _answer(offer, Offer.Result.EXPIRED)
    return offer_next(offer.order_id)


@transaction.atomic
def assign_rider(order_id: int, rider: Rider, *, by) -> Order:
    order = Order.objects.select_for_update().get(pk=order_id)
    if order.rider_id is not None:
        raise OfferError("taken", "This order already has a rider.")
    if order.status not in (
        Order.Status.ACCEPTED,
        Order.Status.PREPARING,
        Order.Status.READY,
    ):
        raise OfferError("not_ready", "Only orders the shop accepted need a rider.")
    if rider.status != Rider.Status.APPROVED:
        raise OfferError("not_approved", "Only approved riders can be assigned.")
    if rider.user_id == order.customer_id:
        raise OfferError("own_order", "A rider can't deliver their own order.")
    for pending in Offer.objects.select_for_update().filter(
        order=order, result=Offer.Result.PENDING
    ):
        _answer(pending, Offer.Result.WITHDRAWN)
    _assign(order, rider, by=by, how="admin")
    return order

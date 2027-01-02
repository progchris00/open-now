"""Complaints, blocks and inquiries (S4-11.1, S4-12.1, S2-18.1)."""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from audit.log import record
from catalog.models import Category, Shop
from orders.models import Order

from .models import BlockedNumber, Complaint, Inquiry

INQUIRY_TEMPLATE = "shop_inquiry"
REFUSED_REASON = "The customer refused an order at the door; held for review."


class SupportError(Exception):
    pass


def is_blocked(mobile: str) -> bool:
    return (
        bool(mobile)
        and BlockedNumber.objects.filter(mobile=mobile, active=True).exists()
    )


def report_problem(order: Order, *, by, type: str, details: str) -> Complaint:
    if order.customer_id != by.pk:
        raise SupportError("You can only report your own orders.")
    complaint = Complaint.objects.create(
        order=order, reported_by=by, type=type, details=details
    )
    record(who=by, what="complaint.created", target=complaint, after={"type": type})
    return complaint


def report_not_mine(order: Order, *, mobile: str, details: str) -> Complaint:
    """'I didn't place this order', from the number the order texted."""
    if not order.customer_mobile or order.customer_mobile != mobile:
        raise SupportError("Use the number that got the text about this order.")
    complaint = Complaint.objects.create(
        order=order,
        reporter_mobile=mobile,
        type=Complaint.Type.NOT_MY_ORDER,
        details=details,
    )
    record(
        who=None,
        what="complaint.created",
        target=complaint,
        after={"type": "not_my_order"},
    )
    return complaint


def resolve(
    complaint: Complaint, resolution: str, *, by, refund: bool = False
) -> Complaint:
    if refund:
        # T3: a refund takes back the Balik Suki points of that order.
        from loyalty.services import reverse

        reverse(complaint.order)
    complaint.status = Complaint.Status.RESOLVED
    complaint.resolution = resolution
    complaint.resolved_at = timezone.now()
    complaint.save(update_fields=["status", "resolution", "resolved_at"])
    record(
        who=by,
        what="complaint.resolved",
        target=complaint,
        after={"resolution": resolution},
    )
    return complaint


def block(mobile: str, reason: str, *, by) -> BlockedNumber:
    entry = BlockedNumber.objects.create(mobile=mobile, reason=reason, blocked_by=by)
    record(who=by, what="number.blocked", target=entry, after={"reason": reason})
    return entry


def unblock(entry: BlockedNumber, *, by) -> BlockedNumber:
    entry.active = False
    entry.save(update_fields=["active"])
    record(who=by, what="number.unblocked", target=entry)
    return entry


def hold_after_refusal(order: Order, reason: str = "refused") -> None:
    """T1: a refusal (or an unreachable or unpaid COD order) is a strike.
    1 = warning, 2 = cash on delivery off for a while, 3 = blocked for review.
    This replaced "one refusal blocks COD until an admin reviews"."""
    from accounts.tiers import add_strike

    if order.customer_id:
        add_strike(order.customer, reason, order)


def send_inquiry(shop: Shop, *, name: str, mobile: str, message: str) -> Inquiry:
    if (
        shop.category.kind != Category.Kind.SERVICE
        or shop.status != Shop.Status.APPROVED
    ):
        raise SupportError("Only service businesses take inquiries.")
    inquiry = Inquiry.objects.create(
        shop=shop, name=name, mobile=mobile, message=message
    )

    from sms.tasks import send_sms

    owner = shop.owner.account.mobile
    text = (
        f"Openow: new inquiry for {shop.name} from {name} ({mobile}). "
        "Open the app to reply."
    )
    from notifications.services import from_sms

    from_sms(
        to=owner,
        message=text,
        event_key=f"inquiry:{inquiry.pk}",
        template=INQUIRY_TEMPLATE,
    )
    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=f"inquiry:{inquiry.pk}",
            to=owner,
            template=INQUIRY_TEMPLATE,
            message=text,
        ),
        robust=True,
    )
    return inquiry

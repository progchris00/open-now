"""UI20-3: hints for the admins' pages (core/events.py), from model saves, so
every path that changes an order, an application or a check-in is covered.
Only the kind is sent; the pages refetch what they show."""

from __future__ import annotations

from django.db.models.signals import post_save


def _orders(sender, **kwargs):
    from .events import to_admins

    to_admins("orders")


def _approvals(sender, **kwargs):
    from .events import to_admins

    to_admins("approvals")


def _checkins(sender, **kwargs):
    from .events import to_admins

    to_admins("checkins")


def _activity(sender, created=False, **kwargs):
    # UI31-3: a new audit entry or complaint: Needs you and activity refresh.
    if not created:
        return
    from .events import to_admins

    to_admins("activity")


def connect() -> None:
    from catalog.models import DailyCheckIn, PaymentQr, Shop, ShopDocument
    from orders.models import Order
    from riders.models import Rider

    post_save.connect(_orders, sender=Order, dispatch_uid="live-orders")
    for model in (Shop, Rider, ShopDocument, PaymentQr):
        post_save.connect(
            _approvals, sender=model, dispatch_uid=f"live-approvals-{model.__name__}"
        )
    post_save.connect(_checkins, sender=DailyCheckIn, dispatch_uid="live-checkins")
    from audit.models import AuditLog
    from support.models import Complaint

    post_save.connect(_activity, sender=AuditLog, dispatch_uid="live-activity-audit")
    post_save.connect(
        _activity, sender=Complaint, dispatch_uid="live-activity-complaint"
    )

"""N1: create, read and clean up notifications.

Every text Openow sends to someone with an account also becomes a
notification (from_sms, called by each app's queue_sms). Codes never do:
they are secrets and expire in minutes.
"""

from __future__ import annotations

import re
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from settings_store.cache import get_setting

from .models import Notification

SECRET_TEMPLATES = frozenset({"login_code", "order_code"})

TITLES = {
    "order": "Order update",
    "offer": "New delivery offer",
    "shop": "Your shop",
    "checkin": "Daily check-in",
    "bill": "Monthly bill",
    "inquiry": "Message from Openow",
    "rider": "Rider account",
}

# UI39-2: kinds come from SMS templates or message prefixes, so groups are
# matched by prefix. Anything else is "account".
GROUPS: dict[str, tuple[str, ...]] = {
    "offers": ("offer",),
    "orders": ("order",),
    "money": ("bill", "payment", "rider_settle", "cash", "earn", "settle"),
    "support": ("support", "inquiry"),
}
GROUP_NAMES = (*GROUPS, "account")


def group_of(kind: str) -> str:
    for group, prefixes in GROUPS.items():
        if kind.startswith(prefixes):
            return group
    return "account"


def group_filter(group: str):
    """A Q for one group, or None for an unknown group (no filter)."""
    from django.db.models import Q

    def any_prefix(prefixes) -> Q:
        q = Q()
        for prefix in prefixes:
            q |= Q(kind__startswith=prefix)
        return q

    if group in GROUPS:
        return any_prefix(GROUPS[group])
    if group == "account":
        return ~any_prefix([p for prefixes in GROUPS.values() for p in prefixes])
    return None


ORDER_ID = re.compile(r"^order:(\d+):")


def _role(user) -> str:
    account = getattr(user, "account", None)
    role = getattr(account, "role", "customer")
    if role != "rider" and user.shop_roles.filter(active=True).exists():
        return "merchant"
    return role


def link_for(user, *, order_id: int | None = None, kind: str = "") -> str:
    role = _role(user)
    if order_id is not None:
        return {
            "merchant": "/merchant/orders",
            "rider": "/rider/tasks",
        }.get(role, f"/orders/{order_id}")
    if kind.startswith("offer"):
        return "/rider"
    if kind.startswith("bill"):
        return "/merchant/bill"
    if kind.startswith(("shop", "checkin")):
        return "/merchant"
    return ""


def notify(
    user,
    *,
    kind: str,
    title: str,
    body: str = "",
    link: str | None = None,
    order_id: int | None = None,
    event_key: str = "",
) -> Notification | None:
    if link is None:
        link = link_for(user, order_id=order_id, kind=kind)
    if event_key:
        found = Notification.objects.filter(user=user, event_key=event_key).first()
        if found:
            return found
    try:
        with transaction.atomic():
            created = Notification.objects.create(
                user=user,
                kind=kind[:40],
                title=title[:120],
                body=body[:500],
                link=link[:200],
                event_key=event_key[:200],
            )
    except IntegrityError:
        return Notification.objects.filter(user=user, event_key=event_key).first()
    # UI18-4: the person's open apps refresh at once (pokes, orders, offers).
    from core.events import to_user

    to_user(user, "notification")
    return created


def from_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    """The in-app copy of a text. Unknown numbers and codes are skipped."""
    if template in SECRET_TEMPLATES:
        return
    from accounts.models import Account

    account = Account.objects.select_related("user").filter(mobile=to).first()
    if account is None:
        return
    match = ORDER_ID.match(event_key)
    prefix = event_key.split(":", 1)[0].split("_", 1)[0]
    body = message.removeprefix("Openow: ").strip()
    notify(
        account.user,
        kind=template or prefix,
        title=TITLES.get(prefix, "Openow"),
        body=body,
        order_id=int(match.group(1)) if match else None,
        event_key=f"sms:{event_key}",
    )


def unread_count(user) -> int:
    return Notification.objects.filter(user=user, read_at__isnull=True).count()


def mark_read(user, ids=None) -> int:
    rows = Notification.objects.filter(user=user, read_at__isnull=True)
    if ids is not None:
        rows = rows.filter(pk__in=ids)
    return rows.update(read_at=timezone.now())


def delete_old(now=None) -> int:
    """Read notifications older than notification_keep_days are deleted."""
    days = int(get_setting("notification_keep_days"))
    cutoff = (now or timezone.now()) - timedelta(days=days)
    deleted, _ = Notification.objects.filter(
        read_at__isnull=False, created_at__lt=cutoff
    ).delete()
    return deleted

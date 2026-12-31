"""UI77: the rider's inbox. Openow support first, then the customer chats of
the orders this rider carries, newest message first. The server picks the
orders (never an ID from the page); first names only, no phone numbers."""

from __future__ import annotations

from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from inbox.models import Message as SupportMessage
from inbox.services import read_only, thread_for_rider, unread
from orders.models import Order

from . import rider_chat
from .services import ENDED

MAX_ORDERS = 50
RECENT = timedelta(hours=2)


def _first_name(name: str) -> str:
    return (name or "").strip().split(" ")[0] or "Customer"


def _support_row(rider) -> dict:
    thread = thread_for_rider(rider)
    last = thread.messages.order_by("-created_at", "-pk").first()
    return {
        "kind": "support",
        "order_id": None,
        "title": "Openow support",
        "subtitle": "Customer service",
        "last_message": (last.body or "Photo") if last else "",
        "last_from_me": bool(last and last.side == SupportMessage.Side.PARTY),
        "last_at": last.created_at if last else None,
        "unread": unread(thread, SupportMessage.Side.PARTY),
        "open": not read_only(thread),
    }


def _order_row(order: Order) -> dict | None:
    if not rider_chat.visible(order):
        return None
    last = order.rider_messages.order_by("-created_at", "-pk").first()
    is_open = rider_chat.is_open(order)
    if last is None and not is_open:
        return None
    return {
        "kind": "order",
        "order_id": order.pk,
        "title": _first_name(order.customer_name),
        "subtitle": f"Order #{order.pk} from {order.shop.name}",
        "last_message": last.body if last else "",
        "last_from_me": bool(last and last.side == "rider"),
        "last_at": last.created_at if last else None,
        "unread": rider_chat.unread_for(order, "rider"),
        "open": is_open,
    }


def rows_for(rider) -> list[dict]:
    since = timezone.now() - RECENT
    orders = (
        Order.objects.filter(rider=rider)
        .filter(
            ~Q(status__in=ENDED)
            | Q(rider_messages__created_at__gte=since)
            | Q(status_history__changed_at__gte=since)
        )
        .select_related("shop", "rider")
        .distinct()
        .order_by("-pk")[:MAX_ORDERS]
    )
    chats = [row for row in (_order_row(o) for o in orders) if row]
    far_past = timezone.now() - timedelta(days=3650)
    chats.sort(key=lambda r: r["last_at"] or far_past, reverse=True)
    return [_support_row(rider), *chats]

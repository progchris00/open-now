"""UI16-5: open threads, send messages, unread counts, permissions."""

from __future__ import annotations

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from catalog.models import Shop, ShopMember
from notifications.services import notify
from riders.models import Rider

from .models import Message, Thread

PER_MINUTE = 30


class InboxError(Exception):
    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code = code
        self.status = status


def thread_for_shop(shop: Shop) -> Thread:
    thread, _ = Thread.objects.get_or_create(shop=shop)
    return thread


def thread_for_rider(rider: Rider) -> Thread:
    thread, _ = Thread.objects.get_or_create(rider=rider)
    return thread


def thread_for_account(account) -> Thread:
    """UI57: a disabled customer's customer-service thread."""
    thread, _ = Thread.objects.get_or_create(account=account)
    return thread


def party_name(thread: Thread) -> str:
    if thread.shop_id:
        return thread.shop.name
    if thread.account_id:
        return thread.account.name or thread.account.mobile
    return thread.rider.name or "Rider"


def party_users(thread: Thread) -> list:
    if thread.account_id:
        return [thread.account.user]
    if thread.rider_id:
        return [thread.rider.user]
    users = {thread.shop.owner}
    users |= {
        m.user
        for m in ShopMember.objects.filter(
            shop=thread.shop, active=True, role=ShopMember.Role.MANAGER
        ).select_related("user")
    }
    return list(users)


def read_only(thread: Thread) -> bool:
    """UI57: never closed: a disabled shop, rider or customer can still reach
    Openow support (from the locked screen it is the only way in)."""
    return False


def own_thread(user, prefer: str = "") -> Thread | None:
    """The shop's (owner or active manager) or the rider's own thread."""
    shop = Shop.objects.filter(owner=user).exclude(
        status=Shop.Status.DISABLED
    ).first() or next(
        (
            m.shop
            for m in ShopMember.objects.filter(
                user=user, active=True, role=ShopMember.Role.MANAGER
            ).select_related("shop")
        ),
        None,
    )
    if shop is None:
        shop = Shop.objects.filter(owner=user).first()
    rider = Rider.objects.filter(user=user).first()
    if prefer == "rider" and rider:
        return thread_for_rider(rider)
    if shop:
        return thread_for_shop(shop)
    if rider:
        return thread_for_rider(rider)
    # UI58: a paused customer writes to Openow from the paused notice.
    account = getattr(user, "account", None)
    if account and account.role == "customer" and account.status == "paused":
        return thread_for_account(account)
    return None


def author_label(message: Message) -> str:
    if message.side == Message.Side.PARTY:
        return party_name(message.thread)
    account = getattr(message.author, "account", None)
    name = (account.name if account else "") or "Admin"
    return f"{name.split()[0]}, Openow"


def _limit(user) -> None:
    key = f"inbox-rate:{user.pk}"
    cache.add(key, 0, 60)
    if cache.incr(key) > PER_MINUTE:
        raise InboxError("too_many", "Too many messages. Wait a minute.", 429)


@transaction.atomic
def send(thread: Thread, user, body: str, *, side: str, photo=None) -> Message:
    if read_only(thread):
        raise InboxError("read_only", "This conversation is closed.", 409)
    body = (body or "").strip()
    if not body and photo is None:
        raise InboxError("empty", "Write a message or add a photo.", 400)
    content = None
    if photo is not None:
        from catalog.photos import prepared

        # UI18-3: checked and re-encoded like every upload (core.images).
        content, extension = prepared(photo, "pickup_photo_max_mb", "document")
    _limit(user)
    now = timezone.now()
    message = Message(thread=thread, side=side, author=user, body=body)
    if content is not None:
        message.photo.save(f"thread-{thread.pk}{extension}", content, save=False)
    message.save()
    thread.last_message_at = now
    if side == Message.Side.ADMIN:
        thread.admin_read_at = now
    else:
        thread.party_read_at = now
    thread.save(update_fields=["last_message_at", "admin_read_at", "party_read_at"])
    from core.events import to_admins, to_user

    if side == Message.Side.PARTY:
        to_admins("inbox")
    if side == Message.Side.ADMIN and not thread.account_id:
        link = "/rider/support" if thread.rider_id else "/merchant/support"
        for person in party_users(thread):
            to_user(person, "support")
            notify(
                person,
                kind="support_message",
                title="Openow support",
                body=message.body[:140] or "Sent a photo",
                link=link,
            )
    return message


def unread(thread: Thread, side: str) -> int:
    """Messages from the other side since this side last read."""
    other = Message.Side.PARTY if side == Message.Side.ADMIN else Message.Side.ADMIN
    seen = thread.admin_read_at if side == Message.Side.ADMIN else thread.party_read_at
    messages = thread.messages.filter(side=other)
    return messages.filter(created_at__gt=seen).count() if seen else messages.count()


def mark_read(thread: Thread, side: str) -> None:
    had_unread = unread(thread, side) > 0
    field = "admin_read_at" if side == Message.Side.ADMIN else "party_read_at"
    setattr(thread, field, timezone.now())
    thread.save(update_fields=[field])
    if had_unread:
        # UI20-4: the other side's "Sent ✓" turns into "Seen ✓✓" at once.
        from core.events import to_admins, to_user

        if side == Message.Side.ADMIN:
            for person in party_users(thread):
                to_user(person, "seen")
        else:
            to_admins("seen")

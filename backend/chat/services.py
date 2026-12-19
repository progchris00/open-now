"""L1: who may read and write a conversation, the order chat window, rate
limit, blocks, reports, SMS nudges and retention."""

from __future__ import annotations

from datetime import timedelta

from django.db.models import Max, Q
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import ChatBlock, Conversation, Message

RATE_PER_MINUTE = 20
ORDER_WINDOW = timedelta(hours=24)
ENDED = ("delivered", "rejected", "cancelled", "failed", "not_collected")


class ChatError(Exception):
    def __init__(self, code: str, message: str, status: int = 409) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


def side_of(conversation: Conversation, user) -> str | None:
    """customer, shop, or None for anyone else."""
    if conversation.customer_id == user.pk:
        return Message.Side.CUSTOMER
    if conversation.shop.members.filter(user=user, active=True).exists():
        return Message.Side.SHOP
    return None


def visible_to(user):
    return Conversation.objects.filter(
        Q(customer=user) | Q(shop__members__user=user, shop__members__active=True)
    ).distinct()


def blocked(shop, customer) -> bool:
    return ChatBlock.objects.filter(shop=shop, customer=customer).exists()


def open_conversation(customer, shop, order=None) -> tuple[Conversation, bool]:
    if blocked(shop, customer):
        raise ChatError("blocked", "This shop is not taking your messages.", 403)
    if order is not None:
        return Conversation.objects.get_or_create(
            order=order, defaults={"shop": shop, "customer": customer}
        )
    return Conversation.objects.get_or_create(
        shop=shop, customer=customer, order__isnull=True
    )


def can_write(conversation: Conversation, now=None) -> bool:
    if conversation.status == Conversation.Status.CLOSED:
        return False
    if blocked(conversation.shop, conversation.customer):
        return False
    order = conversation.order
    if order is None or order.status not in ENDED:
        return True
    last = order.status_history.aggregate(last=Max("changed_at"))["last"]
    return last is None or (now or timezone.now()) - last <= ORDER_WINDOW


def send(conversation: Conversation, user, body: str) -> Message:
    side = side_of(conversation, user)
    if side is None:
        raise Conversation.DoesNotExist
    if side == Message.Side.CUSTOMER and blocked(conversation.shop, user):
        raise ChatError("blocked", "This shop is not taking your messages.", 403)
    if not can_write(conversation):
        raise ChatError("chat_closed", "This chat is closed. You can still read it.")
    minute_ago = timezone.now() - timedelta(minutes=1)
    if (
        Message.objects.filter(sender=user, created_at__gte=minute_ago).count()
        >= RATE_PER_MINUTE
    ):
        raise ChatError(
            "too_fast", "Slow down: wait a minute before sending more.", 429
        )
    message = Message.objects.create(
        conversation=conversation, sender=user, side=side, body=body.strip()
    )
    conversation.last_message_at = message.created_at
    conversation.save(update_fields=["last_message_at"])
    return message


def mark_read(conversation: Conversation, user) -> int:
    side = side_of(conversation, user)
    return (
        conversation.messages.filter(read_at__isnull=True)
        .exclude(side=side)
        .update(read_at=timezone.now())
    )


def unread_for(conversation: Conversation, side: str) -> int:
    return conversation.messages.filter(read_at__isnull=True).exclude(side=side).count()


def block(conversation: Conversation, *, reason: str, by) -> None:
    ChatBlock.objects.get_or_create(
        shop=conversation.shop,
        customer=conversation.customer,
        defaults={"reason": reason.strip(), "blocked_by": by},
    )
    record(who=by, what="chat.blocked", target=conversation, after={"reason": reason})


def report(conversation: Conversation, *, reason: str, by) -> None:
    conversation.reported_at = timezone.now()
    conversation.report_reason = reason.strip()
    conversation.save(update_fields=["reported_at", "report_reason"])
    record(who=by, what="chat.reported", target=conversation, after={"reason": reason})


def admin_may_read(conversation: Conversation) -> bool:
    if conversation.reported_at:
        return True
    order = conversation.order
    return bool(order and order.complaints.exists())


def text_unread(now=None) -> int:
    """Text the other side about a message still unread after a while."""
    from accounts.services import queue_sms

    if not get_setting("chat_sms_enabled"):
        return 0
    now = now or timezone.now()
    after = now - timedelta(minutes=int(get_setting("chat_sms_after_minutes")))
    cooldown = now - timedelta(minutes=int(get_setting("chat_sms_cooldown_minutes")))
    sent = 0
    rows = (
        Conversation.objects.filter(
            messages__read_at__isnull=True,
            messages__created_at__lte=after,
        )
        .filter(Q(last_sms_at__isnull=True) | Q(last_sms_at__lt=cooldown))
        .distinct()
    )
    for conversation in rows.select_related(
        "shop__owner__account", "customer__account"
    ):
        last = (
            conversation.messages.filter(read_at__isnull=True, created_at__lte=after)
            .exclude(side=Message.Side.SYSTEM)
            .last()
        )
        if last is None:
            continue
        if last.side == Message.Side.CUSTOMER:
            to = getattr(conversation.shop.owner, "account", None)
            text = (
                f"Openow: a customer messaged {conversation.shop.name}. Open your chat."
            )
        else:
            to = getattr(conversation.customer, "account", None)
            text = f"Openow: {conversation.shop.name} replied to you. Open your chat."
        if to is None or not to.mobile:
            continue
        queue_sms(
            to=to.mobile,
            code="",
            message=text,
            event_key=f"chat:{conversation.pk}:{last.pk}",
        )
        conversation.last_sms_at = now
        conversation.save(update_fields=["last_sms_at"])
        sent += 1
    return sent


def delete_old(now=None) -> int:
    now = now or timezone.now()
    cutoff = now - timedelta(days=int(get_setting("chat_keep_days")))
    rows = Message.objects.filter(created_at__lt=cutoff).exclude(
        conversation__order__complaints__status="open"
    )
    count, _ = rows.delete()
    return count

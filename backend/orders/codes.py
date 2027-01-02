"""The SMS code that confirms every order (C3).

Placing an order texts the customer a 6-digit code; only an HMAC of it is
stored. The order stays unconfirmed (the shop does not see it and its accept
timer does not start) until the customer types the code. After
order_code_minutes the order can't be confirmed any more and the order code
timer cancels it, with nothing owed. otp_max_attempts wrong codes use the
code up; Resend code (at most every otp_resend_seconds) sends a new one.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import Order

ORDER_CODE_TEMPLATE = "order_code"


class CodeError(Exception):
    """code: wrong_code (400) | code_expired (410) | too_many_tries (429) |
    resend_too_soon (429) | already_confirmed (409)"""

    STATUS = {
        "wrong_code": 400,
        "already_confirmed": 409,
        "code_expired": 410,
        "too_many_tries": 429,
        "resend_too_soon": 429,
    }

    def __init__(self, code: str, message: str, tries_left: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.status = self.STATUS[code]
        self.tries_left = tries_left


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    from .messages import queue_sms as send

    send(to=to, message=message, event_key=event_key, template=template)


def _hash(order_id: int, code: str) -> str:
    key = settings.SECRET_KEY.encode()
    return hmac.new(
        key, f"order:{order_id}:{code}".encode(), hashlib.sha256
    ).hexdigest()


def code_minutes() -> int:
    return int(get_setting("order_code_minutes"))


def confirm_by(order: Order) -> datetime | None:
    """When an unconfirmed order stops being confirmable (None once confirmed)."""
    if order.confirmed_at is not None:
        return None
    return order.created_at + timedelta(minutes=code_minutes())


def resend_after(order: Order) -> datetime | None:
    if order.confirmed_at is not None or order.confirm_code_sent_at is None:
        return None
    return order.confirm_code_sent_at + timedelta(
        seconds=int(get_setting("otp_resend_seconds"))
    )


def send_code(order: Order) -> str:
    """A new code for the order, texted once the transaction commits.
    Returns it (for the guarded e2e_order_code command only)."""
    from .messages import short_number

    code = f"{secrets.randbelow(10**6):06d}"
    order.confirm_code_hash = _hash(order.pk, code)
    order.confirm_code_sent_at = timezone.now()
    order.confirm_attempts = 0
    order.save(
        update_fields=["confirm_code_hash", "confirm_code_sent_at", "confirm_attempts"]
    )
    account = getattr(order.customer, "account", None)
    if account is None:
        return code
    queue_sms(
        to=account.mobile,
        message=(
            f"Openow: {code} is the code for your order #{short_number(order)} at "
            f"{order.shop.name}. Type it in the app within {code_minutes()} minutes "
            "to send the order to the shop. Never share it."
        ),
        event_key=f"order_code:{order.pk}:{order.confirm_code_sent_at.timestamp():.0f}",
        template=ORDER_CODE_TEMPLATE,
    )
    return code


def _expired(order: Order) -> bool:
    deadline = confirm_by(order)
    return (
        order.status != Order.Status.NEW
        or deadline is None
        or timezone.now() >= deadline
    )


def confirm_with_code(order_id: int, customer, code: str) -> Order:
    """The customer types the code. Raises Order.DoesNotExist for someone
    else's order and CodeError when it can't be confirmed.

    The error is raised after the transaction commits, so a wrong code
    still counts against the tries."""
    order, refused = _check_code(order_id, customer, code)
    if refused is not None:
        raise refused
    return order


@transaction.atomic
def _check_code(order_id: int, customer, code: str) -> tuple[Order, CodeError | None]:
    order = Order.objects.select_for_update().get(pk=order_id, customer=customer)
    if order.confirmed_at is not None:
        return order, None
    if _expired(order):
        return order, CodeError(
            "code_expired", "The time to confirm this order has passed."
        )
    most = int(get_setting("otp_max_attempts"))
    used_up = CodeError("too_many_tries", "Too many wrong codes. Send a new code.")
    if order.confirm_attempts >= most:
        return order, used_up
    if not order.confirm_code_hash or not hmac.compare_digest(
        order.confirm_code_hash, _hash(order.pk, code.strip())
    ):
        order.confirm_attempts += 1
        order.save(update_fields=["confirm_attempts"])
        left = most - order.confirm_attempts
        if left <= 0:
            return order, used_up
        return order, CodeError(
            "wrong_code", "That code is not right.", tries_left=left
        )
    return mark_confirmed(order.pk, by=customer), None


@transaction.atomic
def resend_code(order_id: int, customer) -> Order:
    order = Order.objects.select_for_update().get(pk=order_id, customer=customer)
    if order.confirmed_at is not None:
        raise CodeError("already_confirmed", "This order is already confirmed.")
    if _expired(order):
        raise CodeError("code_expired", "The time to confirm this order has passed.")
    after = resend_after(order)
    if after is not None and timezone.now() < after:
        from accounts.services import seconds_left, wait_message

        raise CodeError(
            "resend_too_soon", wait_message(seconds_left(after, timezone.now()))
        )
    send_code(order)
    record(who=customer, what="order.code_resent", target=order)
    return order


@transaction.atomic
def mark_confirmed(order_id: int, *, by=None) -> Order:
    """The order is the customer's: the shop sees it and its accept timer
    starts. Repeats change nothing."""
    order = Order.objects.select_for_update().get(pk=order_id)
    if order.confirmed_at is not None:
        return order
    order.confirmed_at = timezone.now()
    order.confirm_code_hash = ""
    order.save(update_fields=["confirmed_at", "confirm_code_hash"])
    record(who=by or order.customer, what="order.confirmed", target=order)
    from .services import start_accept_timer

    transaction.on_commit(lambda: start_accept_timer(order.pk), robust=True)
    return order

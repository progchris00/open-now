"""UI37-3: ask a rider to bring the cash they carry to the office.

A text: "Openow: please settle ₱X at the office today. Thank you!" At most
once every 4 hours per rider, so a rider isn't pestered; audited as
rider.settle_asked with the amount. It only asks; it never changes cash.
"""

from __future__ import annotations

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from audit.log import record

from .models import Rider

COOLDOWN_SECONDS = 4 * 3600
TEMPLATE = "rider_settle_cash"


class SettleError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _send(to: str, message: str, key: str) -> None:
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=key, to=to, template=TEMPLATE, message=message
        ),
        robust=True,
    )


def _clock(moment) -> str:
    return timezone.localtime(moment).strftime("%I:%M %p").lstrip("0")


def ask_to_settle(rider: Rider, by) -> str:
    """Text the rider; returns the number texted, or raises SettleError."""
    account = getattr(rider.user, "account", None)
    mobile = getattr(account, "mobile", "")
    if not mobile:
        raise SettleError("no_phone", "This rider has no mobile number.")
    if rider.cash_on_hand <= 0:
        raise SettleError("no_cash", "This rider has no cash to settle.")
    key = f"rider-settle:{rider.pk}"
    now = timezone.now()
    # add() is atomic: two clicks at once send one text.
    if not cache.add(key, now.timestamp(), COOLDOWN_SECONDS):
        asked = timezone.datetime.fromtimestamp(
            float(cache.get(key) or now.timestamp()), tz=timezone.get_current_timezone()
        )
        again = asked + timezone.timedelta(seconds=COOLDOWN_SECONDS)
        raise SettleError(
            "too_soon",
            f"Already asked at {_clock(asked)}. "
            f"You can ask again after {_clock(again)}.",
        )
    amount = f"{rider.cash_on_hand:,.2f}"
    _send(
        mobile,
        f"Openow: please settle ₱{amount} at the office today. Thank you!",
        f"rider-settle:{rider.pk}:{int(now.timestamp())}",
    )
    record(
        who=by,
        what="rider.settle_asked",
        target=rider,
        after={"amount": f"{rider.cash_on_hand:.2f}"},
    )
    return mobile

"""Whether a shop is open right now (S1-09.1).

Store hours are local Manila times. A day whose closing time is earlier than
its opening time runs past midnight (a 6 pm to 2 am night market). The daily
check-in (S2-06) refines this for the current day.
"""

from __future__ import annotations

from datetime import datetime, time
from zoneinfo import ZoneInfo

from django.conf import settings
from django.utils import timezone

from .models import Shop, StoreHours


def local_now(now: datetime | None = None) -> datetime:
    return (now or timezone.now()).astimezone(ZoneInfo(settings.TIME_ZONE))


def open_between(opens: time, closes: time, at: time) -> bool:
    if opens <= closes:
        return opens <= at < closes
    return at >= opens or at < closes


def is_open(shop: Shop, now: datetime | None = None) -> bool:
    local = local_now(now)
    hours = next((h for h in shop.hours.all() if h.day == local.weekday()), None)
    if hours is None or hours.closed:
        return False
    return open_between(hours.opens, hours.closes, local.time())


def todays_hours(shop: Shop, now: datetime | None = None) -> StoreHours | None:
    local = local_now(now)
    return next((h for h in shop.hours.all() if h.day == local.weekday()), None)

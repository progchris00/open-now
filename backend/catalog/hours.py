"""Whether a shop is open right now (S1-09.1, S2-06.1).

Store hours are local Manila times. A day whose closing time is earlier than
its opening time runs past midnight (a 6 pm to 2 am night market). The daily
check-in decides the day it answers for: closed, other hours, or the usual
hours. A shop that does not answer opens on its usual hours.
"""

from __future__ import annotations

from datetime import date, datetime, time
from zoneinfo import ZoneInfo

from django.conf import settings
from django.utils import timezone

from .models import DailyCheckIn, Shop

Hours = tuple[time | None, time | None, bool]  # opens, closes, closed
Answer = tuple[str, time | None, time | None]  # answer, opens, closes


def local_now(now: datetime | None = None) -> datetime:
    return (now or timezone.now()).astimezone(ZoneInfo(settings.TIME_ZONE))


def open_between(opens: time, closes: time, at: time) -> bool:
    if opens <= closes:
        return opens <= at < closes
    return at >= opens or at < closes


def hours_for_day(usual: Hours, answer: Answer | None) -> Hours:
    """The hours that apply on a day, given that day's check-in answer."""
    if answer is None or answer[0] == DailyCheckIn.Answer.USUAL:
        return usual
    if answer[0] == DailyCheckIn.Answer.CLOSED:
        return (None, None, True)
    return (answer[1], answer[2], False)


def checkin_on(shop: Shop, day: date) -> DailyCheckIn | None:
    prefetched = getattr(shop, "todays_checkins", None)
    if prefetched is not None:
        return next((c for c in prefetched if c.date == day), None)
    return shop.checkins.filter(date=day).first()


def effective_hours(shop: Shop, now: datetime | None = None) -> Hours:
    local = local_now(now)
    usual_row = next((h for h in shop.hours.all() if h.day == local.weekday()), None)
    usual: Hours = (
        (usual_row.opens, usual_row.closes, usual_row.closed)
        if usual_row is not None
        else (None, None, True)
    )
    checkin = checkin_on(shop, local.date())
    answer = (checkin.answer, checkin.opens, checkin.closes) if checkin else None
    return hours_for_day(usual, answer)


def second_range(shop: Shop, now: datetime | None = None) -> tuple[time, time] | None:
    """M7: today's second range, when the shop opens on its usual hours."""
    local = local_now(now)
    checkin = checkin_on(shop, local.date())
    if checkin and checkin.answer != DailyCheckIn.Answer.USUAL:
        return None
    row = next((h for h in shop.hours.all() if h.day == local.weekday()), None)
    if row is None or row.closed or row.opens2 is None or row.closes2 is None:
        return None
    return (row.opens2, row.closes2)


def is_open(shop: Shop, now: datetime | None = None) -> bool:
    opens, closes, closed = effective_hours(shop, now)
    if closed or opens is None or closes is None:
        return False
    at = local_now(now).time()
    if open_between(opens, closes, at):
        return True
    later = second_range(shop, now)
    return later is not None and open_between(later[0], later[1], at)


def closed_notice(shop: Shop, now: datetime | None = None) -> str:
    """The message customers see when the shop checked in as closed."""
    checkin = checkin_on(shop, local_now(now).date())
    if checkin and checkin.answer == DailyCheckIn.Answer.CLOSED:
        return checkin.customer_message
    return ""

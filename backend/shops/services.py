"""A merchant's own shop: sign-up, the valid-ID photo and approval (S2-03.1),
the usual hours and own-rider setting (S2-05.1) and the daily check-in
(S2-06.1).

sign_up() turns a signed-in customer into a merchant with a shop waiting for
approval. save_id_photo() keeps the ID in private storage after checking it
is a real image within id_photo_max_mb. approve_shop() (used by the admin
approvals, S3-19) needs the ID photo, audits the decision and texts the
merchant.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.gis.geos import Point
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction

from accounts.models import Account
from audit.log import record
from catalog.hours import local_now
from catalog.models import Area, Category, DailyCheckIn, Shop, StoreHours
from settings_store.cache import get_setting

SHOP_APPROVED_TEMPLATE = "shop_approved"


class CheckInError(Exception):
    """code: checkin_locked | checkin_has_orders (M2)"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


ACTIVE_TODAY = ("accepted", "preparing", "ready", "with_rider")


def change_until_hour() -> int:
    return int(get_setting("checkin_change_until"))


def checkin_locked(shop: Shop, now=None) -> bool:
    """Today's answer can't change any more (M2): it exists and the hour is
    at or after checkin_change_until. The first answer is never locked."""
    local = local_now(now)
    answered = DailyCheckIn.objects.filter(shop=shop, date=local.date()).exists()
    return answered and local.hour >= change_until_hour()


def has_active_orders_today(shop: Shop, now=None) -> bool:
    from orders.models import Order

    local = local_now(now)
    start = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return Order.objects.filter(
        shop=shop, status__in=ACTIVE_TODAY, created_at__gte=start
    ).exists()


def senior_pwd_floor() -> Decimal:
    return Decimal(str(get_setting("senior_pwd_discount_min_percent")))


def default_senior_pwd_percent() -> Decimal:
    """M4: a new shop starts at the old global percent, never below the floor."""
    default = Decimal(str(get_setting("senior_pwd_discount_percent")))
    return max(default, senior_pwd_floor())


class DiscountError(Exception):
    pass


def set_senior_pwd_percent(shop: Shop, percent: Decimal, *, by) -> Shop:
    """M4: the shop's own Senior/PWD percent, from the floor up to 100."""
    floor = senior_pwd_floor()
    if not floor <= percent <= Decimal("100"):
        raise DiscountError(
            f"The discount must be at least {floor.normalize():f} % and at most 100 %."
        )
    before = shop.senior_pwd_percent
    shop.senior_pwd_percent = percent
    shop.save(update_fields=["senior_pwd_percent"])
    record(
        who=by,
        what="shop.discount_percent_changed",
        target=shop,
        before={"senior_pwd_percent": str(before)},
        after={"senior_pwd_percent": str(percent)},
    )
    return shop


class SignUpError(Exception):
    """code: already_has_shop | invalid_photo | photo_too_large |
    outside_service_area"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class ApprovalError(Exception):
    pass


@dataclass(frozen=True)
class ShopDetails:
    name: str
    category: Category
    area: Area | None
    barangay: str
    street: str
    landmark: str
    latitude: float
    longitude: float


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    # N1: the same news, in the app.
    from notifications.services import from_sms

    from_sms(to=to, message=message, event_key=event_key, template=template)
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=template, message=message
        ),
        robust=True,
    )


def _area_of(details: ShopDetails) -> Area:
    """A3: the shop's area comes from its pin; a chosen area must contain it."""
    from catalog.areas import area_for_point, contains, point

    where = point(details.latitude, details.longitude)
    if details.area is not None:
        if contains(details.area, where):
            return details.area
    else:
        found = area_for_point(details.latitude, details.longitude)
        if found is not None:
            return found
    raise SignUpError(
        "outside_service_area",
        "Openow doesn't deliver there yet. Put the pin on your shop inside a "
        "service area.",
    )


@transaction.atomic
def sign_up(account: Account, details: ShopDetails) -> Shop:
    if Shop.objects.filter(owner=account.user).exists():
        raise SignUpError("already_has_shop", "You already have a shop.")
    area = _area_of(details)

    shop = Shop.objects.create(
        senior_pwd_percent=default_senior_pwd_percent(),
        owner=account.user,
        name=details.name,
        category=details.category,
        area=area,
        barangay=details.barangay,
        street=details.street,
        landmark=details.landmark,
        location=Point(details.longitude, details.latitude, srid=4326),
        status=Shop.Status.PENDING,
    )
    if account.role != Account.Role.MERCHANT:
        before = account.role
        account.role = Account.Role.MERCHANT
        account.save(update_fields=["role"])
        record(
            who=account.user,
            what="account.role_changed",
            target=account,
            before={"role": before},
            after={"role": account.role},
        )
    record(
        who=account.user,
        what="shop.signed_up",
        target=shop,
        after={"name": shop.name, "area": shop.area_id, "status": shop.status},
    )
    return shop


def save_id_photo(shop: Shop, photo: UploadedFile) -> Shop:
    from core.images import ImageError, compress

    try:
        content, extension = compress(
            photo, "document", max_mb=float(get_setting("id_photo_max_mb"))
        )
    except ImageError as error:
        raise SignUpError(error.code, str(error)) from error
    photo = content
    old = shop.id_photo.name if shop.id_photo else None
    shop.id_photo.save(f"shop-{shop.pk}{extension}", photo, save=True)
    if old:
        shop.id_photo.storage.delete(old)
    # M6: the ID is the owner_id document, reviewed by an admin.
    from catalog.models import ShopDocument

    ShopDocument.objects.create(shop=shop, kind="owner_id", file=shop.id_photo.name)
    record(who=shop.owner, what="shop.id_photo_added", target=shop)
    return shop


@transaction.atomic
def approve_shop(shop: Shop, *, by) -> Shop:
    from .documents import missing_for_approval

    missing = missing_for_approval(shop)
    if missing:
        error = ApprovalError("Finish the shop's required profile items first.")
        error.missing = missing
        raise error
    before = shop.status
    shop.status = Shop.Status.APPROVED
    shop.save(update_fields=["status"])
    record(
        who=by,
        what="shop.approved",
        target=shop,
        before={"status": before},
        after={"status": shop.status},
    )
    queue_sms(
        to=shop.owner.account.mobile,
        message=(
            f"Openow: {shop.name} is approved. Add your products and answer the "
            "daily check-in to start taking orders."
        ),
        event_key=f"shop_approved:{shop.pk}",
        template=SHOP_APPROVED_TEMPLATE,
    )
    return shop


@dataclass(frozen=True)
class DayHours:
    day: int
    opens: time | None
    closes: time | None
    closed: bool
    opens2: time | None = None
    closes2: time | None = None


@transaction.atomic
def set_hours(shop: Shop, days: list[DayHours], uses_own_rider: bool, *, by) -> Shop:
    """Replace the usual hours of all seven days (S2-05.1)."""
    before = {
        "hours": [
            [h.day, str(h.opens), str(h.closes), h.closed] for h in shop.hours.all()
        ],
        "uses_own_rider": shop.uses_own_rider,
    }
    StoreHours.objects.filter(shop=shop).delete()
    StoreHours.objects.bulk_create(
        StoreHours(
            shop=shop,
            day=d.day,
            opens=None if d.closed else d.opens,
            closes=None if d.closed else d.closes,
            opens2=None if d.closed else d.opens2,
            closes2=None if d.closed else d.closes2,
            closed=d.closed,
        )
        for d in days
    )
    shop.uses_own_rider = uses_own_rider
    shop.save(update_fields=["uses_own_rider"])
    record(
        who=by,
        what="shop.hours_changed",
        target=shop,
        before=before,
        after={
            "hours": [
                [
                    d.day,
                    str(d.opens),
                    str(d.closes),
                    str(d.opens2),
                    str(d.closes2),
                    d.closed,
                ]
                for d in days
            ],
            "uses_own_rider": uses_own_rider,
        },
    )
    return shop


@dataclass(frozen=True)
class CheckInAnswer:
    answer: str
    opens: time | None = None
    closes: time | None = None
    reason: str = ""
    message: str = ""
    days: int = 1


@transaction.atomic
def check_in(shop: Shop, answer: CheckInAnswer, *, by, now=None) -> DailyCheckIn:
    """Answer today's check-in (S2-06.1); a closure can cover several days.

    Answering again replaces the answer for that day.
    """
    today = local_now(now).date()
    if checkin_locked(shop, now):
        raise CheckInError(
            "checkin_locked",
            f"Today's answer is locked after {change_until_hour():02d}:00.",
        )
    if answer.answer == DailyCheckIn.Answer.CLOSED and has_active_orders_today(
        shop, now
    ):
        raise CheckInError(
            "checkin_has_orders",
            "You have orders in progress today. Finish them before closing.",
        )
    span = answer.days if answer.answer == DailyCheckIn.Answer.CLOSED else 1
    saved = None
    for offset in range(span):
        saved, _ = DailyCheckIn.objects.update_or_create(
            shop=shop,
            date=today + timedelta(days=offset),
            defaults={
                "answer": answer.answer,
                "opens": answer.opens,
                "closes": answer.closes,
                "private_reason": answer.reason,
                "customer_message": answer.message,
            },
        )
    if (
        shop.status == Shop.Status.PAUSED
        and last_status_reason(shop) == AUTOPAUSE_REASON
    ):
        set_shop_status(shop, Shop.Status.APPROVED, "Answered the check-in", by=by)
    record(
        who=by,
        what="shop.checked_in",
        target=shop,
        after={
            "date": str(today),
            "answer": answer.answer,
            "days": span,
            "opens": str(answer.opens) if answer.opens else None,
            "closes": str(answer.closes) if answer.closes else None,
        },
    )
    return saved


ADMIN_STATUSES = (Shop.Status.APPROVED, Shop.Status.PAUSED, Shop.Status.DISABLED)


@transaction.atomic
def set_shop_status(shop: Shop, status: str, reason: str, *, by) -> Shop:
    """Pause, disable or restore a shop (S3-19.1). Customers stop seeing a
    paused or disabled shop at once; orders already placed still finish."""
    if status not in ADMIN_STATUSES:
        raise ValueError(f"Unknown shop status {status!r}.")
    before = shop.status
    shop.status = status
    shop.save(update_fields=["status"])
    record(
        who=by,
        what="shop.status_changed",
        target=shop,
        before={"status": before},
        after={"status": status, "reason": reason},
    )
    return shop


def record_id_photo_view(shop: Shop, *, by) -> None:
    record(who=by, what="shop.id_photo_viewed", target=shop)


# --- Check-in timers (S2-07.1, S2-07.2) ------------------------------------------

AUTOPAUSE_REASON = "Missed the first order of the day"
CHECKIN_REMINDER_TEMPLATE = "checkin_reminder"


def last_status_reason(shop: Shop) -> str:
    """The reason given with the shop's latest status change, if any."""
    from audit.models import AuditLog

    last = (
        AuditLog.objects.filter(
            what="shop.status_changed",
            target_type="catalog.shop",
            target_id=str(shop.pk),
        )
        .order_by("-pk")
        .first()
    )
    return (last.after or {}).get("reason", "") if last else ""


def send_checkin_reminders(now=None) -> int:
    """Text every approved shop that has not answered today's check-in and
    opens within checkin_reminder_minutes. One text per shop and day."""
    local = local_now(now)
    lead = timedelta(minutes=int(get_setting("checkin_reminder_minutes")))
    answered = DailyCheckIn.objects.filter(date=local.date()).values("shop_id")
    hours = (
        StoreHours.objects.filter(
            day=local.weekday(),
            closed=False,
            shop__status=Shop.Status.APPROVED,
        )
        .exclude(shop_id__in=answered)
        .select_related("shop__owner__account")
    )
    sent = 0
    for row in hours:
        opens = datetime.combine(local.date(), row.opens, tzinfo=local.tzinfo)
        if opens - lead <= local < opens:
            queue_sms(
                to=row.shop.owner.account.mobile,
                message=(
                    f"Openow: Are you open today? Answer the check-in for "
                    f"{row.shop.name} in the app before {row.opens:%H:%M}."
                ),
                event_key=f"checkin:{row.shop_id}:{local.date()}",
                template=CHECKIN_REMINDER_TEMPLATE,
            )
            sent += 1
    return sent


def _first_order_today_without_checkin(order) -> bool:
    local = local_now(order.created_at)
    start = local.replace(hour=0, minute=0, second=0, microsecond=0)
    earlier = order.shop.orders.filter(created_at__gte=start, pk__lt=order.pk)
    checked_in = DailyCheckIn.objects.filter(shop=order.shop, date=local.date())
    return not earlier.exists() and not checked_in.exists()


def schedule_first_order_check(order_id: int) -> None:
    """After placing: if this is the shop's first order of a day it did not
    check in, check back in first_order_autopause_minutes."""
    from orders.models import Order

    from .tasks import first_order_check

    order = Order.objects.select_related("shop").get(pk=order_id)
    if _first_order_today_without_checkin(order):
        first_order_check.apply_async(
            args=[order_id],
            countdown=int(get_setting("first_order_autopause_minutes")) * 60,
        )


def missed_first_order(order_id: int, now=None) -> bool:
    """Pause the shop if its first order is still unanswered. True if paused."""
    from django.utils import timezone

    from orders.models import Order

    order = Order.objects.select_related("shop").get(pk=order_id)
    shop = order.shop
    wait = timedelta(minutes=int(get_setting("first_order_autopause_minutes")))
    if (
        order.status != Order.Status.NEW
        or shop.status != Shop.Status.APPROVED
        or (now or timezone.now()) < order.created_at + wait
        or DailyCheckIn.objects.filter(
            shop=shop, date=local_now(order.created_at).date()
        ).exists()
    ):
        return False
    set_shop_status(shop, Shop.Status.PAUSED, AUTOPAUSE_REASON, by=None)
    return True

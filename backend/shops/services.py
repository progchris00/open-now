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
from datetime import time, timedelta

from django.contrib.gis.geos import Point
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction

from accounts.models import Account
from audit.log import record
from catalog.hours import local_now
from catalog.models import Area, Category, DailyCheckIn, Shop, StoreHours
from settings_store.cache import get_setting

SHOP_APPROVED_TEMPLATE = "shop_approved"

# Leading bytes of the image types a phone camera produces.
IMAGE_SIGNATURES = {
    b"\xff\xd8\xff": ".jpg",
    b"\x89PNG\r\n\x1a\n": ".png",
}


class SignUpError(Exception):
    """code: already_has_shop | invalid_photo | photo_too_large"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class ApprovalError(Exception):
    pass


@dataclass(frozen=True)
class ShopDetails:
    name: str
    category: Category
    area: Area
    barangay: str
    street: str
    landmark: str
    latitude: float
    longitude: float


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=template, message=message
        ),
        robust=True,
    )


@transaction.atomic
def sign_up(account: Account, details: ShopDetails) -> Shop:
    if Shop.objects.filter(owner=account.user).exists():
        raise SignUpError("already_has_shop", "You already have a shop.")

    shop = Shop.objects.create(
        owner=account.user,
        name=details.name,
        category=details.category,
        area=details.area,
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


def image_extension(head: bytes) -> str | None:
    for signature, extension in IMAGE_SIGNATURES.items():
        if head.startswith(signature):
            return extension
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return ".webp"
    return None


def save_id_photo(shop: Shop, photo: UploadedFile) -> Shop:
    limit = int(get_setting("id_photo_max_mb")) * 1024 * 1024
    if photo.size > limit:
        raise SignUpError("photo_too_large", "The photo is too large.")
    extension = image_extension(photo.read(12))
    photo.seek(0)
    if extension is None:
        raise SignUpError("invalid_photo", "Upload a photo (JPEG, PNG or WebP).")

    old = shop.id_photo.name if shop.id_photo else None
    shop.id_photo.save(f"shop-{shop.pk}{extension}", photo, save=True)
    if old:
        shop.id_photo.storage.delete(old)
    record(who=shop.owner, what="shop.id_photo_added", target=shop)
    return shop


@transaction.atomic
def approve_shop(shop: Shop, *, by) -> Shop:
    if not shop.id_photo:
        raise ApprovalError("A shop needs its valid-ID photo before approval.")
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
            "hours": [[d.day, str(d.opens), str(d.closes), d.closed] for d in days],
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
def check_in(shop: Shop, answer: CheckInAnswer, *, by) -> DailyCheckIn:
    """Answer today's check-in (S2-06.1); a closure can cover several days.

    Answering again replaces the answer for that day.
    """
    today = local_now().date()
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

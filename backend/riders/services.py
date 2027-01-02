"""Rider sign-up, photos, orientation, approval and going online.

S3-07.1 sign-up with a license, a selfie and the orientation video;
S3-08.1 going online with the cash on hand; S3-19.1 the admin side.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.utils import timezone

from accounts.models import Account
from audit.log import record
from catalog.models import Area
from settings_store.cache import get_setting

from .models import Rider

RIDER_APPROVED_TEMPLATE = "rider_approved"
PHOTO_FIELDS = {"license": "license_photo", "selfie": "selfie"}
ADMIN_STATUSES = (Rider.Status.APPROVED, Rider.Status.PAUSED, Rider.Status.DISABLED)


class RiderError(Exception):
    """code: already_a_rider | invalid_photo | photo_too_large | not_ready |
    not_approved | busy | no_photo"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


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


@transaction.atomic
def sign_up(account: Account, area: Area, name: str = "", *, place=None) -> Rider:
    if Rider.objects.filter(user=account.user).exists():
        raise RiderError("already_a_rider", "You already signed up as a rider.")
    rider = Rider.objects.create(
        user=account.user, area=area, name=name.strip() or account.name, place=place
    )
    before = account.role
    account.role = Account.Role.RIDER
    account.save(update_fields=["role"])
    record(
        who=account.user,
        what="account.role_changed",
        target=account,
        before={"role": before},
        after={"role": account.role},
    )
    record(
        who=account.user, what="rider.signed_up", target=rider, after={"area": area.pk}
    )
    return rider


REVIEWED = (Rider.Status.APPROVED, Rider.Status.PAUSED)


def _check_not_busy(rider: Rider) -> None:
    from .dispatch import busy_rider_ids

    if busy_rider_ids().filter(rider_id=rider.pk).exists():
        raise RiderError("busy", "Finish your delivery first.")


def _back_to_review(rider: Rider, kind: str, change: str) -> None:
    """UI78: an approved (or paused) rider changed a document: pending and
    offline until an admin approves again; an open offer is passed on."""
    from notifications.services import notify

    from .dispatch import OfferError, decline_offer
    from .models import Offer

    before = rider.status
    rider.status = Rider.Status.PENDING
    rider.online = False
    rider.location = None
    rider.location_at = None
    rider.docs_changed_at = timezone.now()
    # UI87-5: the changed sign-up is reviewed and submitted again.
    rider.submitted_at = None
    rider.save(
        update_fields=[
            "status",
            "online",
            "location",
            "location_at",
            "docs_changed_at",
            "submitted_at",
        ]
    )
    record(
        who=rider.user,
        what="rider.documents_changed",
        target=rider,
        before={"status": before},
        after={"status": rider.status, "photo": kind, "change": change},
    )
    for open_offer in Offer.objects.filter(rider=rider, result=Offer.Result.PENDING):
        try:
            decline_offer(open_offer, rider)
        except OfferError:
            pass
    notify(
        rider.user,
        kind="rider_review",
        title="Openow is checking your documents",
        body="You can't take deliveries until they're approved.",
        link="/rider",
    )


@transaction.atomic
def save_photo(rider: Rider, kind: str, photo: UploadedFile) -> Rider:
    from core.images import ImageError, compress

    rider = Rider.objects.select_for_update().get(pk=rider.pk)
    _check_not_busy(rider)
    profile = "selfie" if kind == "selfie" else "document"
    try:
        photo, extension = compress(
            photo, profile, max_mb=float(get_setting("id_photo_max_mb"))
        )
    except ImageError as error:
        raise RiderError(error.code, str(error)) from error

    field = getattr(rider, PHOTO_FIELDS[kind])
    old = field.name if field else None
    field.save(f"rider-{rider.pk}-{kind}{extension}", photo, save=True)
    if old:
        transaction.on_commit(lambda: field.storage.delete(old))
    record(who=rider.user, what=f"rider.{kind}_added", target=rider)
    if rider.status in REVIEWED:
        _back_to_review(rider, kind, "replaced")
    return rider


@transaction.atomic
def delete_photo(rider: Rider, kind: str) -> Rider:
    """UI78: the rider removes a document (the file is deleted too)."""
    rider = Rider.objects.select_for_update().get(pk=rider.pk)
    field = getattr(rider, PHOTO_FIELDS[kind])
    if not field:
        raise RiderError("no_photo", "There is no photo to delete.")
    _check_not_busy(rider)
    name, storage = field.name, field.storage
    setattr(rider, PHOTO_FIELDS[kind], "")
    rider.save(update_fields=[PHOTO_FIELDS[kind]])
    transaction.on_commit(lambda: storage.delete(name))
    record(who=rider.user, what=f"rider.{kind}_deleted", target=rider)
    if rider.status in REVIEWED:
        _back_to_review(rider, kind, "deleted")
    return rider


def finish_orientation(rider: Rider) -> Rider:
    if rider.orientation_done_at is None:
        rider.orientation_done_at = timezone.now()
        rider.save(update_fields=["orientation_done_at"])
        record(who=rider.user, what="rider.orientation_done", target=rider)
    return rider


@transaction.atomic
def submit_sign_up(rider: Rider) -> Rider:
    """UI87-5: the rider sends their finished sign-up for review (once)."""
    done = (rider.name, rider.license_photo, rider.selfie, rider.orientation_done_at)
    if not all(done):
        raise RiderError(
            "not_ready",
            "Finish your details, both photos and the orientation first.",
        )
    if rider.submitted_at is None:
        rider.submitted_at = timezone.now()
        rider.save(update_fields=["submitted_at"])
        record(
            who=rider.user,
            what="rider.submitted",
            target=rider,
            before={},
            after={"submitted_at": rider.submitted_at.isoformat()},
        )
    return rider


def approve_rider(rider: Rider, *, by) -> Rider:
    if not (rider.license_photo and rider.selfie and rider.orientation_done_at):
        raise RiderError(
            "not_ready", "A rider needs a license, a selfie and the orientation."
        )
    before = rider.status
    rider.status = Rider.Status.APPROVED
    rider.docs_changed_at = None
    rider.save(update_fields=["status", "docs_changed_at"])
    record(
        who=by,
        what="rider.approved",
        target=rider,
        before={"status": before},
        after={"status": rider.status},
    )
    queue_sms(
        to=rider.user.account.mobile,
        message="Openow: you are approved as a rider. Go online to get offers.",
        event_key=f"rider_approved:{rider.pk}",
        template=RIDER_APPROVED_TEMPLATE,
    )
    return rider


HOLDS = {"30m": 30, "1h": 60, "2h": 120}


def hold_end(hold: str | None):
    """UI10-4: when a hold of this length ends (None = until restored)."""
    from catalog.hours import local_now

    if hold in HOLDS:
        return timezone.now() + timedelta(minutes=HOLDS[hold])
    if hold == "eod":
        return local_now().replace(hour=23, minute=59, second=0, microsecond=0)
    return None


@transaction.atomic
def set_rider_status(
    rider: Rider, status: str, reason: str, *, by, hold: str | None = None
) -> Rider:
    if status not in ADMIN_STATUSES:
        raise ValueError(f"Unknown rider status {status!r}.")
    before = rider.status
    rider.status = status
    if status != Rider.Status.APPROVED:
        rider.online = False
    rider.paused_until = hold_end(hold) if status == Rider.Status.PAUSED else None
    rider.save(update_fields=["status", "online", "paused_until"])
    record(
        who=by,
        what="rider.status_changed",
        target=rider,
        before={"status": before},
        after={
            "status": status,
            "reason": reason,
            "until": rider.paused_until.isoformat() if rider.paused_until else None,
        },
    )
    return rider


@transaction.atomic
def go_online(rider: Rider, cash_on_hand: Decimal) -> Rider:
    if rider.status != Rider.Status.APPROVED:
        raise RiderError("not_approved", "Only approved riders can go online.")
    rider.online = True
    rider.cash_on_hand = cash_on_hand
    rider.save(update_fields=["online", "cash_on_hand"])
    record(
        who=rider.user,
        what="rider.online",
        target=rider,
        after={"cash_on_hand": str(cash_on_hand)},
    )
    return rider


def go_offline(rider: Rider) -> Rider:
    rider.online = False
    # UI10-8: the last position is forgotten when the rider goes offline.
    rider.location = None
    rider.location_at = None
    rider.save(update_fields=["online", "location", "location_at"])
    record(who=rider.user, what="rider.offline", target=rider)
    return rider


def record_photo_view(rider: Rider, kind: str, *, by) -> None:
    record(who=by, what="rider.photo_viewed", target=rider, after={"photo": kind})


LOCATION_EVERY = 20  # seconds between stored fixes
WORST_ACCURACY = 200  # metres


def share_location(rider: Rider, lat: float, lng: float) -> bool:
    """UI10-8: keep an online rider's position; False when skipped (too soon)."""
    from django.contrib.gis.geos import Point
    from django.core.cache import cache

    if not rider.online:
        raise RiderError("offline", "Go online to share your location.")
    if not cache.add(f"rider-location:{rider.pk}", True, LOCATION_EVERY):
        return False
    rider.location = Point(lng, lat, srid=4326)
    rider.location_at = timezone.now()
    rider.save(update_fields=["location", "location_at"])
    return True

from celery import shared_task


@shared_task
def offer_expired(offer_id: int) -> int | None:
    """Fires at an offer's expiry; moves the order to the next rider."""
    from .dispatch import expire_offer

    next_offer = expire_offer(offer_id)
    return next_offer.pk if next_offer else None


@shared_task
def delete_old_proof_photos(now=None) -> int:
    """G1: delete pickup photos older than proof_photo_keep_days, unless the
    order has an open complaint. Returns how many were deleted."""
    from datetime import timedelta

    from django.utils import timezone

    from settings_store.cache import get_setting
    from support.models import Complaint

    from .models import DeliveryPhoto, PickupPhoto

    cutoff = (now or timezone.now()) - timedelta(
        days=int(get_setting("proof_photo_keep_days"))
    )
    open_orders = Complaint.objects.filter(status=Complaint.Status.OPEN).values(
        "order_id"
    )
    deleted = 0
    # UI11-3: delivery photos are kept and deleted like pickup photos.
    for model in (PickupPhoto, DeliveryPhoto):
        old = (
            model.objects.filter(taken_at__lt=cutoff)
            .exclude(image="")
            .exclude(order_id__in=open_orders)
        )
        for photo in old:
            photo.image.storage.delete(photo.image.name)
            model.objects.filter(pk=photo.pk).update(image="")
            deleted += 1
    return deleted


def _text(*, to: str, message: str, event_key: str) -> None:
    from django.db import transaction

    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template="rider_hold_ended", message=message
        ),
        robust=True,
    )


@shared_task
def end_holds(now=None) -> int:
    """UI10-4: riders whose hold has run out can go online again (every 5 min)."""
    from django.utils import timezone

    from audit.log import record

    from .models import Rider

    now = now or timezone.now()
    due = list(
        Rider.objects.select_related("user__account").filter(
            status=Rider.Status.PAUSED,
            paused_until__isnull=False,
            paused_until__lte=now,
        )
    )
    for rider in due:
        rider.status = Rider.Status.APPROVED
        rider.paused_until = None
        rider.online = False
        rider.save(update_fields=["status", "paused_until", "online"])
        record(
            who=None,
            what="rider.hold_ended",
            target=rider,
            after={"status": "approved"},
        )
        _text(
            to=rider.user.account.mobile,
            message="Openow: your hold has ended. You can go online again.",
            event_key=f"rider-hold-ended:{rider.pk}:{int(now.timestamp())}",
        )
    return len(due)

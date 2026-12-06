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

    from .models import PickupPhoto

    cutoff = (now or timezone.now()) - timedelta(
        days=int(get_setting("proof_photo_keep_days"))
    )
    open_orders = Complaint.objects.filter(status=Complaint.Status.OPEN).values(
        "order_id"
    )
    old = (
        PickupPhoto.objects.filter(taken_at__lt=cutoff)
        .exclude(image="")
        .exclude(order_id__in=open_orders)
    )
    deleted = 0
    for photo in old:
        photo.image.storage.delete(photo.image.name)
        PickupPhoto.objects.filter(pk=photo.pk).update(image="")
        deleted += 1
    return deleted

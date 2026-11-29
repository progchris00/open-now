from celery import shared_task


@shared_task
def offer_expired(offer_id: int) -> int | None:
    """Fires at an offer's expiry; moves the order to the next rider."""
    from .dispatch import expire_offer

    next_offer = expire_offer(offer_id)
    return next_offer.pk if next_offer else None

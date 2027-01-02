"""C8: Senior/PWD ID photos for the discount.

Who sees one: the customer, the shop of an order that used it (until 7 days
after the order ends) and admins (audited). A deleted ID is hidden from the
customer at once; its photo is kept discount_id_keep_days after the last
order that used it, for disputes, then removed.
"""

from __future__ import annotations

from datetime import timedelta

from django.db.models import Max
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import DiscountId

NOT_VALID = "Senior/PWD ID not valid"
REJECTED_LIMIT = 3
SHOP_DAYS = 7
ENDED = ("delivered", "rejected", "cancelled", "failed")


class DiscountIdError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


def under_review(user) -> bool:
    """Three rejected IDs: no discount until an admin looks at the account."""
    return (
        DiscountId.objects.filter(user=user, status=DiscountId.Status.REJECTED).count()
        >= REJECTED_LIMIT
    )


def upload_id(user, *, kind: str, name_on_id: str, upload) -> DiscountId:
    from core.images import ImageError, compress

    if under_review(user):
        raise DiscountIdError(
            "discount_under_review",
            "The discount is paused on this account until our team checks it.",
            409,
        )
    try:
        content, extension = compress(
            upload, "document", max_mb=float(get_setting("id_photo_max_mb"))
        )
    except ImageError as error:
        raise DiscountIdError(error.code, str(error)) from error
    from django.utils import timezone

    # Upload is only reached with consent (the view refuses consent=false).
    row = DiscountId(
        user=user,
        kind=kind,
        name_on_id=name_on_id.strip(),
        consented_at=timezone.now(),
    )
    row.photo.save(f"id-{user.pk}{extension}", content, save=False)
    row.save()
    record(who=user, what="discount_id.uploaded", target=row)
    return row


def usable_id(user, pk) -> DiscountId:
    row = (
        DiscountId.objects.filter(pk=pk, user=user, deleted_at__isnull=True)
        .exclude(status=DiscountId.Status.REJECTED)
        .first()
    )
    if row is None or under_review(user):
        raise DiscountIdError(
            "discount_id", "Upload a valid Senior or PWD ID to get the discount."
        )
    return row


def mark_rejected(order) -> None:
    """The shop rejected the order because the ID did not look valid."""
    if order.discount_id_used_id:
        DiscountId.objects.filter(pk=order.discount_id_used_id).update(
            status=DiscountId.Status.REJECTED, reason=NOT_VALID
        )


def shop_can_see(order, now=None) -> bool:
    if not order.discount_id_used_id:
        return False
    if order.status not in ENDED:
        return True
    last = order.status_history.aggregate(last=Max("changed_at"))["last"]
    return last is None or (now or timezone.now()) - last <= timedelta(days=SHOP_DAYS)


def delete_old_ids(now=None) -> int:
    """Remove deleted IDs once no order used them within the keep days."""
    now = now or timezone.now()
    cutoff = now - timedelta(days=int(get_setting("discount_id_keep_days")))
    removed = 0
    for row in DiscountId.objects.filter(deleted_at__lte=cutoff):
        if row.orders.filter(created_at__gt=cutoff).exists():
            continue
        row.photo.delete(save=False)
        row.delete()
        removed += 1
    return removed

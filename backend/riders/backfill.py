"""UI10-5: fill `approved_at` for rows approved before the field existed.

The time comes from the earliest matching audit entry (shop.approved /
rider.approved); without one, the sign-up time. Used by the data
migrations, which pass their historical models.
"""

from __future__ import annotations


def backfill_approved_at(model, what: str, audit=None, label: str | None = None) -> int:
    if audit is None:
        from audit.models import AuditLog as audit
    label = label or model._meta.label_lower
    rows = model.objects.filter(status="approved", approved_at__isnull=True)
    done = 0
    for row in rows.iterator():
        entry = (
            audit.objects.filter(target_type=label, target_id=str(row.pk), what=what)
            .order_by("when")
            .values_list("when", flat=True)
            .first()
        )
        model.objects.filter(pk=row.pk).update(approved_at=entry or row.created_at)
        done += 1
    return done


def stamp_approval(instance, kwargs: dict) -> None:
    """Called from save(): the first time the row is approved, note when."""
    from django.utils import timezone

    if instance.status == "approved" and instance.approved_at is None:
        instance.approved_at = timezone.now()
        fields = kwargs.get("update_fields")
        if fields is not None:
            kwargs["update_fields"] = {*fields, "approved_at"}

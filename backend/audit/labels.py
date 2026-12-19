"""UI7-4: friendly names for audit targets, resolved in bulk (one query per type)."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable

from django.apps import apps
from django.db.models import Q

from .models import AuditLog

# The dashboard's kinds of action, by the start of `what`.
KINDS: dict[str, tuple[str, ...]] = {
    "order": ("order.", "orders."),
    "shop": ("shop.", "product."),
    "rider": ("rider.",),
    "money": ("bill.", "cash.", "payment."),
    "area": ("area.",),
    "security": ("admin.", "account.", "number.", "setting.", "discount_id."),
    "talk": ("complaint.", "chat.", "review.", "customer."),
}


def kind_filter(kind: str) -> Q:
    query = Q()
    for prefix in KINDS[kind]:
        query |= Q(what__startswith=prefix)
    return query


def _label(obj) -> str | None:
    if obj._meta.label_lower == "orders.order":
        return f"Order #{obj.pk}"
    name = getattr(obj, "name", None)
    if isinstance(name, str) and name:
        return name
    account = getattr(obj, "account", None)
    account_name = getattr(account, "name", None)
    if isinstance(account_name, str) and account_name:
        return account_name
    return None


def target_labels(entries: Iterable[AuditLog]) -> dict[tuple[str, str], str | None]:
    wanted: dict[str, set[str]] = defaultdict(set)
    for entry in entries:
        wanted[entry.target_type].add(entry.target_id)
    labels: dict[tuple[str, str], str | None] = {}
    for label, ids in wanted.items():
        if label == "setting" or "." not in label:
            continue
        try:
            model = apps.get_model(label)
        except (LookupError, ValueError):
            continue
        pks = [pk for pk in ids if pk.isdigit()]
        if not pks:
            continue
        for obj in model._default_manager.filter(pk__in=pks):
            labels[(label, str(obj.pk))] = _label(obj)
    return labels


# UI31-1: names people search by, per target type (shops, riders, people).
_NAMED = {
    "catalog.shop": ("catalog.Shop", "name__icontains"),
    "riders.rider": ("riders.Rider", "name__icontains"),
    "auth.user": ("auth.User", "account__name__icontains"),
}


def target_label_search(q: str) -> Q:
    """Entries whose target's name contains q (at most 200 targets a type)."""
    match = Q(pk__in=[])
    for target_type, (model_label, lookup) in _NAMED.items():
        model = apps.get_model(model_label)
        pks = model._default_manager.filter(**{lookup: q}).values_list("pk", flat=True)[
            :200
        ]
        ids = [str(pk) for pk in pks]
        if ids:
            match |= Q(target_type=target_type, target_id__in=ids)
    digits = "".join(ch for ch in q if ch.isdigit())
    if len(digits) >= 4:
        users = apps.get_model("auth.User")._default_manager.filter(
            account__mobile__contains=digits
        )
        ids = [str(pk) for pk in users.values_list("pk", flat=True)[:200]]
        if ids:
            match |= Q(target_type="auth.user", target_id__in=ids)
    return match

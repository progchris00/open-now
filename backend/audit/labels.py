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

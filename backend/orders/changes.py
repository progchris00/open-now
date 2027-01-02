"""Shop sends a change when an item runs out (S3-03.1).

The shop marks an item of an Accepted order unavailable, optionally with a
replacement from its own menu. The customer decides before preparing
starts (preparing is refused while a change is pending):

    approve   the replacement takes the item's place, or the item is
              removed when none was offered
    decline   the item is removed; with cancel=True the order is cancelled
              for free

Either way the order is cancelled for free when no item would be left.
Totals are worked out again with the same rules as placing: delivery and
service fees stay, the Senior/PWD discount follows the new items, and the
bill is raised to the new total when it no longer covers it.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from audit.log import record
from catalog.models import Product
from pricing.discount import CartLine as DiscountLine
from pricing.discount import senior_pwd_discount

from .cash import change_due, order_total, to_peso
from .models import Order, OrderChange
from .transitions import transition

CANCELLED_REASON = "Cancelled after an item ran out."


class ChangeError(Exception):
    """code: not_accepted | pending | decided | bad_replacement"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@transaction.atomic
def propose_change(
    order: Order, *, item_id: int, replacement_id: int | None, note: str, by
) -> OrderChange:
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != Order.Status.ACCEPTED:
        raise ChangeError(
            "not_accepted", "Changes can only be sent before preparing starts."
        )
    item = order.items.filter(pk=item_id).first()
    if item is None:
        raise ChangeError("bad_replacement", "That item is not in this order.")
    if order.changes.filter(item=item, status=OrderChange.Status.PENDING).exists():
        raise ChangeError("pending", "This item already has a change waiting.")

    replacement = None
    if replacement_id is not None:
        replacement = Product.objects.filter(
            pk=replacement_id, shop=order.shop, available=True, archived=False
        ).first()
        if replacement is None or replacement.pk == item.product_id:
            raise ChangeError(
                "bad_replacement",
                "Pick an available replacement from your own menu.",
            )

    change = OrderChange.objects.create(
        order=order,
        item=item,
        item_name=item.name,
        replacement=replacement,
        note=note.strip(),
    )
    record(
        who=by,
        what="order.change_sent",
        target=order,
        after={
            "item": item.name,
            "replacement": replacement.name if replacement else None,
        },
    )
    from .messages import change_text

    change_text(order, change)
    return change


def _retotal(order: Order) -> None:
    items = list(order.items.select_related("product"))
    items_total = sum((item.line_total for item in items), Decimal("0"))
    discount = senior_pwd_discount(
        [
            DiscountLine(
                unit_price=item.unit_price,
                quantity=item.quantity,
                discount_eligible=item.product.discount_eligible,
            )
            for item in items
        ],
        senior_pwd=order.senior_pwd,
        # M4: the percent the order was placed with, not today's.
        percent=(
            order.discount_percent
            if order.discount_percent is not None
            else order.shop.senior_pwd_percent
        ),
    )
    total = order_total(
        items_total, order.delivery_fee, order.service_fee, discount=discount
    )
    order.items_total = to_peso(items_total)
    order.discount = to_peso(discount)
    order.total = total
    order.bill = max(order.bill, total)
    order.change = change_due(bill=order.bill, total=total)
    order.save(update_fields=["items_total", "discount", "total", "bill", "change"])


def _pending(order_id: int, change_id: int, customer) -> tuple[Order, OrderChange]:
    order = Order.objects.select_for_update().get(pk=order_id, customer=customer)
    change = order.changes.select_related("item", "replacement").get(pk=change_id)
    if change.status != OrderChange.Status.PENDING:
        raise ChangeError("decided", "This change was already answered.")
    return order, change


def _finish(order: Order, change: OrderChange, status: str, *, cancel: bool, by):
    # The item may be gone (deleted above); write the decision directly.
    OrderChange.objects.filter(pk=change.pk).update(
        status=status, decided_at=timezone.now()
    )
    record(who=by, what=f"order.change_{status}", target=order)
    if cancel or not order.items.exists():
        order.changes.filter(status=OrderChange.Status.PENDING).update(
            status=OrderChange.Status.DECLINED, decided_at=timezone.now()
        )
        transition(
            order_id=order.pk,
            to=Order.Status.CANCELLED,
            by=by,
            reason=CANCELLED_REASON,
        )
    else:
        _retotal(order)


@transaction.atomic
def approve_change(order_id: int, change_id: int, customer) -> None:
    order, change = _pending(order_id, change_id, customer)
    item = change.item
    if change.replacement is not None:
        product = change.replacement
        item.product = product
        item.name = product.name
        item.options = []
        item.unit_price = product.price
        item.line_total = to_peso(product.price * item.quantity)
        item.save(
            update_fields=["product", "name", "options", "unit_price", "line_total"]
        )
    else:
        item.delete()
    _finish(order, change, OrderChange.Status.APPROVED, cancel=False, by=customer)


@transaction.atomic
def decline_change(order_id: int, change_id: int, customer, *, cancel: bool) -> None:
    order, change = _pending(order_id, change_id, customer)
    if not cancel:
        change.item.delete()
    _finish(order, change, OrderChange.Status.DECLINED, cancel=cancel, by=customer)

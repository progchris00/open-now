"""Pricing and placing a cash-on-delivery order (S2-12.1, S2-08.1, S2-12).

The server works out every amount itself: prices and option price changes
come from the catalog, the delivery fee from pricing.delivery_fee and the
admin settings, the service fee from service_fee_per_order, the Senior/PWD
discount from pricing.discount. Whatever money the client sends is ignored.

Placing is all-or-nothing: the order, its items, the first status row and
the audit entry are written in one transaction. The accept timer is queued
only after that transaction commits.

Each customer's Idempotency-Key places at most one order. Sending the same
order again with the same key returns the first order; sending a different
order with a key already used is a conflict. The unique constraint on
(customer, idempotency_key) settles two requests that arrive together.

Order limits (S2-14): too many open orders is refused; an order over the
customer's peso limit is placed but held for a call from the shop.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone

from audit.log import record
from catalog.models import Product, ProductOption, Shop
from catalog.services import lat_lng, orderable_shop
from pricing.delivery_fee import distance_km, fee_for_area
from pricing.discount import CartLine as DiscountLine
from pricing.discount import senior_pwd_discount
from settings_store.cache import get_setting

from .cash import change_due, order_total, to_peso
from .limits import Decision, check_order_limits
from .models import (
    IDEMPOTENCY_KEY_MAX_LENGTH,
    MAX_PESOS,
    MAX_QUANTITY,
    OPEN_STATUSES,
    Order,
    OrderItem,
    OrderStatusHistory,
)


class PlacementError(ValueError):
    """The order can't be placed. `field` names the request field at fault."""

    field = "non_field_errors"

    def __init__(self, message: str, *, field: str | None = None) -> None:
        super().__init__(message)
        if field is not None:
            self.field = field


class BillTooSmall(PlacementError):
    field = "bill"


class OrderTooLarge(PlacementError):
    """An amount wouldn't fit the order's money columns."""

    field = "items"


class LimitRefused(PlacementError):
    """The customer already has as many open orders as allowed."""

    field = "limits"


class KeyReused(Exception):
    """The Idempotency-Key was already used for a different order."""


@dataclass(frozen=True)
class CartLine:
    product_id: int
    quantity: int
    option_ids: tuple[int, ...] = ()
    note: str = ""

    def identity(self) -> tuple:
        return (self.product_id, tuple(sorted(self.option_ids)), self.note.strip())


@dataclass(frozen=True)
class Delivery:
    """Where the order goes. The number is the account's verified one."""

    name: str = ""
    mobile: str = ""
    barangay: str = ""
    street: str = ""
    landmark: str = ""
    note: str = ""
    pin: tuple[float, float] | None = None  # (latitude, longitude)
    place: object | None = None  # UI15-3: places.Barangay


@dataclass(frozen=True)
class PricedLine:
    product: Product
    options: tuple[ProductOption, ...]
    line: CartLine

    @property
    def unit_price(self) -> Decimal:
        return to_peso(
            self.product.price + sum((o.price_change for o in self.options), Decimal(0))
        )


@dataclass(frozen=True)
class Totals:
    line_totals: tuple[Decimal, ...]
    items_total: Decimal
    delivery_fee: Decimal
    service_fee: Decimal
    discount: Decimal
    total: Decimal
    bill: Decimal
    change: Decimal


@dataclass(frozen=True)
class Quote:
    lines: tuple[PricedLine, ...]
    totals: Totals
    shop: Shop = field(compare=False)
    # C1: how far the pin (or the area center) is from the shop.
    distance_km: Decimal = Decimal("0")
    pin: tuple[float, float] | None = field(default=None, compare=False)

    @property
    def far(self) -> bool:
        return self.distance_km > Decimal(str(get_setting("delivery_max_km")))

    @property
    def undeliverable_reason(self) -> str:
        """A3: why the pin can't get a delivery ("" when it can)."""
        return undeliverable_reason(self.shop, self.pin, self.distance_km)

    @property
    def deliverable(self) -> bool:
        return not self.undeliverable_reason

    @property
    def shop_location(self) -> dict:
        return {"lat": self.shop.location.y, "lng": self.shop.location.x}


def undeliverable_reason(
    shop: Shop, pin: tuple[float, float] | None, distance: Decimal
) -> str:
    """A3: a pin must be inside the shop's service area and within
    delivery_max_km of the shop. No pin: nothing to check yet."""
    if pin is None:
        return ""
    from catalog.areas import contains, point

    limit = Decimal(str(get_setting("delivery_max_km")))
    if distance > limit:
        return f"This pin is too far from the shop (more than {limit} km)."
    if not contains(shop.area, point(*pin)):
        return f"This pin is outside the {shop.area.name} service area."
    return ""


def price_order(
    *,
    lines: Sequence[tuple[Decimal, int]],
    delivery_fee: Decimal,
    service_fee: Decimal,
    bill: Decimal | None,
    discount: Decimal = Decimal("0"),
) -> Totals:
    """Work out an order's money from (unit price, quantity) lines.

    bill=None prices a quote: the bill is taken as the exact total. Raises
    OrderTooLarge when an amount wouldn't fit a money column, and
    BillTooSmall when the bill is below the total. Size is checked first, so
    a huge order gets a clear message instead of an impossible bill.
    """
    line_totals = tuple(to_peso(price * quantity) for price, quantity in lines)
    items_total = sum(line_totals, Decimal("0"))
    if to_peso(delivery_fee) > MAX_PESOS:
        raise OrderTooLarge(
            "The delivery fee for this distance is too large.", field="distance_km"
        )
    total = order_total(items_total, delivery_fee, service_fee, discount=discount)
    if total > MAX_PESOS:
        raise OrderTooLarge(f"Orders can't be more than ₱{MAX_PESOS:,.2f}.")
    if bill is None:
        bill = total
    if to_peso(bill) > MAX_PESOS:
        raise OrderTooLarge(
            f"The bill can't be more than ₱{MAX_PESOS:,.2f}.", field="bill"
        )
    try:
        change = change_due(bill=bill, total=total)
    except ValueError as error:
        raise BillTooSmall(
            f"The bill must be at least the total of ₱{total:,.2f}."
        ) from error
    return Totals(
        line_totals=line_totals,
        items_total=items_total,
        delivery_fee=to_peso(delivery_fee),
        service_fee=to_peso(service_fee),
        discount=to_peso(discount),
        total=total,
        bill=to_peso(bill),
        change=change,
    )


def fingerprint(
    *,
    lines: Sequence[CartLine],
    distance_km: Decimal,
    bill: Decimal,
    payment_method: str,
    senior_pwd: bool = False,
    delivery: Delivery | None = None,
) -> str:
    """A hash of what the customer asked for, to recognise a repeated request."""
    canonical = {
        "lines": sorted([*line.identity(), line.quantity] for line in lines),
        "distance_km": str(Decimal(distance_km).normalize()),
        "bill": str(to_peso(bill)),
        "payment_method": payment_method,
    }
    if senior_pwd:
        canonical["senior_pwd"] = True
    if delivery is not None and delivery != Delivery():
        canonical["delivery"] = [
            delivery.name,
            delivery.barangay,
            delivery.street,
            delivery.landmark,
            delivery.note,
            list(delivery.pin) if delivery.pin else None,
        ]
    encoded = json.dumps(canonical, sort_keys=True, default=str).encode()
    return hashlib.sha256(encoded).hexdigest()


def _existing_order(customer, idempotency_key: str) -> Order | None:
    return Order.objects.filter(
        customer=customer, idempotency_key=idempotency_key
    ).first()


def _replay(order: Order, request_fingerprint: str) -> tuple[Order, bool]:
    if order.request_fingerprint != request_fingerprint:
        raise KeyReused("This Idempotency-Key was already used for another order.")
    return order, False


def _load_lines(lines: Sequence[CartLine]) -> list[PricedLine]:
    if not lines:
        raise PlacementError("The cart is empty.", field="items")

    identities = [line.identity() for line in lines]
    if len(set(identities)) != len(identities):
        raise PlacementError(
            "Each item can only be listed once; change its quantity instead.",
            field="items",
        )
    if any(line.quantity <= 0 for line in lines):
        raise PlacementError("Quantities must be at least 1.", field="items")
    if any(line.quantity > MAX_QUANTITY for line in lines):
        raise PlacementError(
            f"Quantities can't be more than {MAX_QUANTITY:,}.", field="items"
        )

    ids = {line.product_id for line in lines}
    products = (
        Product.objects.filter(archived=False)
        .select_related("shop__area")
        .prefetch_related("shop__hours", "options")
        .in_bulk(ids)
    )
    missing = sorted(product_id for product_id in ids if product_id not in products)
    if missing:
        raise PlacementError(f"Unknown products: {missing}.", field="items")

    shops = {product.shop_id for product in products.values()}
    if len(shops) != 1:
        raise PlacementError("All items must come from one shop.", field="items")
    sold_out = sorted(p.name for p in products.values() if not p.available)
    if sold_out:
        raise PlacementError(f"Sold out: {', '.join(sold_out)}.", field="items")
    shop = next(iter(products.values())).shop
    if not orderable_shop(shop):
        raise PlacementError("This shop can't take orders right now.", field="shop")

    priced = []
    for line in lines:
        product = products[line.product_id]
        by_id = {option.pk: option for option in product.options.all()}
        if any(option_id not in by_id for option_id in line.option_ids):
            raise PlacementError(
                f"An option does not belong to {product.name}.", field="items"
            )
        options = tuple(by_id[option_id] for option_id in sorted(set(line.option_ids)))
        priced.append(PricedLine(product=product, options=options, line=line))
    return priced


def delivery_km(shop: Shop, pin: tuple[float, float] | None) -> Decimal:
    """Distance from the shop to the pin, or to its area center without one."""
    destination = pin if pin is not None else lat_lng(shop.area.center)
    return distance_km(lat_lng(shop.location), destination)


def _discount(priced: Sequence[PricedLine], senior_pwd: bool) -> Decimal:
    """M4: the shop's own Senior/PWD percent."""
    return senior_pwd_discount(
        [
            DiscountLine(
                unit_price=p.unit_price,
                quantity=p.line.quantity,
                discount_eligible=p.product.discount_eligible,
            )
            for p in priced
        ],
        senior_pwd=senior_pwd,
        percent=priced[0].product.shop.senior_pwd_percent,
    )


def _price(
    priced: Sequence[PricedLine],
    distance: Decimal,
    *,
    bill: Decimal | None,
    senior_pwd: bool,
) -> Totals:
    return price_order(
        lines=[(p.unit_price, p.line.quantity) for p in priced],
        delivery_fee=fee_for_area(priced[0].product.shop.area, distance),
        service_fee=to_peso(get_setting("service_fee_per_order")),
        bill=bill,
        discount=_discount(priced, senior_pwd),
    )


def quote(
    lines: Sequence[CartLine],
    *,
    pin: tuple[float, float] | None = None,
    senior_pwd: bool = False,
) -> Quote:
    """Price a cart for display. Raises PlacementError like place_order."""
    priced = _load_lines(lines)
    shop = priced[0].product.shop
    distance = delivery_km(shop, pin)
    totals = _price(priced, distance, bill=None, senior_pwd=senior_pwd)
    return Quote(
        lines=tuple(priced), totals=totals, shop=shop, distance_km=distance, pin=pin
    )


def place_order(
    *,
    customer,
    lines: Sequence[CartLine],
    distance_km: Decimal,
    bill: Decimal,
    payment_method: str,
    idempotency_key: str,
    senior_pwd: bool = False,
    delivery: Delivery | None = None,
    downpayment: bool = False,
    reward_id: int | None = None,
) -> tuple[Order, bool]:
    """Place the order. Returns (order, created).

    Trusted callers only: distance_km sets the delivery fee, so it must come
    from delivery details the server has checked (the API works it out with
    delivery_km), never straight from a request.

    created is False when the same request was already placed with this key.
    Raises PlacementError for a bad request (LimitRefused when the customer
    has too many open orders) and KeyReused for a key used for a different
    order.
    """
    if not 1 <= len(idempotency_key) <= IDEMPOTENCY_KEY_MAX_LENGTH:
        raise PlacementError(
            f"The idempotency key must be 1 to {IDEMPOTENCY_KEY_MAX_LENGTH} "
            "characters.",
            field="idempotency_key",
        )
    request_fingerprint = fingerprint(
        lines=lines,
        distance_km=distance_km,
        bill=bill,
        payment_method=payment_method
        + (":downpayment" if downpayment else "")
        + (f":reward{reward_id}" if reward_id else ""),
        senior_pwd=senior_pwd,
        delivery=delivery,
    )

    existing = _existing_order(customer, idempotency_key)
    if existing is not None:
        return _replay(existing, request_fingerprint)

    _check_method(payment_method, lines)
    if distance_km < 0:
        raise PlacementError("Distance cannot be negative.", field="distance_km")

    _refuse_blocked(customer)
    if payment_method == Order.PaymentMethod.CASH_ON_DELIVERY:
        from accounts.tiers import cod_off_until

        until = cod_off_until(customer)
        if until is not None:
            raise PlacementError(
                "Cash on delivery is off for your number until "
                f"{timezone.localtime(until):%b %d}. You can still pay online.",
                field="payment_method",
            )
    priced = _load_lines(lines)
    if priced[0].product.shop.members.filter(user=customer, active=True).exists():
        # X1/A6: owners and staff may order, but not from their own shop.
        raise PlacementError("You can't order from your own shop.", field="shop")
    totals = _price(priced, distance_km, bill=bill, senior_pwd=senior_pwd)
    # T2: item caps, and the cash limit per tier and shop.
    from . import cod_limits as limits

    limits.check_quantities(priced)
    downpayment = downpayment and payment_method == Order.PaymentMethod.ONLINE
    limits.check(
        customer, priced[0].product.shop, totals.total, payment_method, downpayment
    )
    try:
        needs_shop_call = _check_limits(customer, totals.total)
        unusual = is_unusual(customer, priced)
    except LimitRefused:
        # The open order may be this very request, placed by a twin that won.
        winner = _existing_order(customer, idempotency_key)
        if winner is None:
            raise
        return _replay(winner, request_fingerprint)

    try:
        with transaction.atomic():
            order = _create(
                customer=customer,
                priced=priced,
                totals=totals,
                senior_pwd=senior_pwd,
                needs_shop_call=needs_shop_call,
                unusual=unusual,
                delivery=delivery or Delivery(),
                idempotency_key=idempotency_key,
                request_fingerprint=request_fingerprint,
                distance_km=distance_km,
                payment_method=payment_method,
                downpayment=downpayment,
            )
            if reward_id:
                _redeem(order, reward_id, customer)
    except IntegrityError:
        # Another request with the same key committed first.
        winner = _existing_order(customer, idempotency_key)
        if winner is None:
            raise
        return _replay(winner, request_fingerprint)

    return order, True


def _check_method(payment_method: str, lines: Sequence[CartLine]) -> None:
    """P1: cash on delivery, or online to the shop's own approved QR."""
    if payment_method == Order.PaymentMethod.CASH_ON_DELIVERY:
        return
    if payment_method != Order.PaymentMethod.ONLINE:
        raise PlacementError(
            "Choose cash on delivery or online payment.", field="payment_method"
        )
    from catalog.models import Product

    from .payments import online_available

    product = Product.objects.select_related("shop").filter(pk=lines[0].product_id)
    shop = product.first().shop if product.exists() else None
    if shop is None or not online_available(shop):
        raise PlacementError(
            "This shop doesn't accept online payment yet.", field="payment_method"
        )


def _refuse_blocked(customer) -> None:
    """A blocked number can't order cash on delivery (S4-12, plan 8.3)."""
    from support.services import is_blocked

    account = getattr(customer, "account", None)
    if account is not None and is_blocked(account.mobile):
        raise PlacementError(
            "This number can't order cash on delivery right now. Contact Openow.",
            field="blocked",
        )


def is_unusual(customer, priced: Sequence[PricedLine]) -> bool:
    """S3-02: a big quantity of one item, or many orders within an hour."""
    if any(
        p.line.quantity >= int(get_setting("unusual_item_quantity")) for p in priced
    ):
        return True
    an_hour_ago = timezone.now() - timedelta(hours=1)
    earlier = Order.objects.filter(customer=customer, created_at__gte=an_hour_ago)
    return earlier.count() + 1 >= int(get_setting("unusual_orders_per_hour"))


def _check_limits(customer, total: Decimal) -> bool:
    """Apply the order limits; returns whether the shop must call first."""
    orders = Order.objects.filter(customer=customer)
    check = check_order_limits(
        order_total=total,
        completed_orders=orders.filter(status=Order.Status.DELIVERED).count(),
        open_orders=orders.filter(status__in=OPEN_STATUSES).count(),
    )
    if check.decision is Decision.REFUSE_TOO_MANY_OPEN_ORDERS:
        raise LimitRefused(check.message)
    return check.needs_shop_call


def _create(
    *,
    customer,
    priced: Sequence[PricedLine],
    totals: Totals,
    senior_pwd: bool,
    needs_shop_call: bool,
    delivery: Delivery,
    idempotency_key: str,
    request_fingerprint: str,
    unusual: bool = False,
    distance_km: Decimal | None = None,
    payment_method: str = "cod",
    downpayment: bool = False,
) -> Order:
    from django.contrib.gis.geos import Point

    from .payments import online_amount_for

    shop = priced[0].product.shop
    online = payment_method == Order.PaymentMethod.ONLINE
    order = Order.objects.create(
        customer=customer,
        payment_method=payment_method,
        online_amount=(
            0
            if not online
            else _downpayment_amount(totals.total)
            if downpayment
            else online_amount_for(shop, totals.total, totals.delivery_fee)
        ),
        shop=priced[0].product.shop,
        status=Order.Status.NEW,
        items_total=totals.items_total,
        delivery_fee=totals.delivery_fee,
        service_fee=totals.service_fee,
        discount=totals.discount,
        discount_percent=priced[0].product.shop.senior_pwd_percent,
        delivery_km=distance_km,
        total=totals.total,
        bill=totals.bill,
        change=totals.change,
        senior_pwd=senior_pwd,
        needs_shop_call=needs_shop_call,
        unusual=unusual,
        customer_name=delivery.name,
        customer_mobile=delivery.mobile,
        barangay=delivery.barangay,
        place=delivery.place,
        street=delivery.street,
        landmark=delivery.landmark,
        delivery_note=delivery.note,
        pin=(
            Point(delivery.pin[1], delivery.pin[0], srid=4326) if delivery.pin else None
        ),
        idempotency_key=idempotency_key,
        request_fingerprint=request_fingerprint,
    )
    OrderItem.objects.bulk_create(
        OrderItem(
            order=order,
            product=p.product,
            name=p.product.name,
            options=[option.name for option in p.options],
            note=p.line.note.strip(),
            unit_price=p.unit_price,
            quantity=p.line.quantity,
            line_total=line_total,
        )
        for p, line_total in zip(priced, totals.line_totals, strict=True)
    )
    OrderStatusHistory.objects.create(
        order=order, status=Order.Status.NEW, changed_by=customer
    )
    record(
        who=customer,
        what="order.placed",
        target=order,
        after={
            "status": order.status,
            "shop_id": order.shop_id,
            "items_total": str(order.items_total),
            "delivery_fee": str(order.delivery_fee),
            "service_fee": str(order.service_fee),
            "discount": str(order.discount),
            "total": str(order.total),
            "bill": str(order.bill),
            "change": str(order.change),
            "needs_shop_call": needs_shop_call,
            "unusual": unusual,
        },
    )
    # C3: the customer confirms with the texted code before the shop sees it.
    from .codes import send_code

    send_code(order)
    # robust: the order is already committed, so a broker outage is logged
    # instead of turning a placed order into a 500 for the customer.
    transaction.on_commit(lambda: _start_code_timer(order.pk), robust=True)
    return order


def _start_code_timer(order_id: int) -> None:
    """After placing: cancel the order if it is not confirmed in time (C3)."""
    from .codes import code_minutes
    from .tasks import order_code_expired

    order_code_expired.apply_async(args=[order_id], countdown=code_minutes() * 60 + 5)


def start_accept_timer(order_id: int) -> None:
    """After the customer confirms (C3): start the accept timer and text the
    shop (S3-17.1)."""
    from .tasks import accept_timer_expired, new_order_alert

    accept_timer_expired.apply_async(
        args=[order_id], countdown=int(get_setting("accept_minutes")) * 60
    )
    new_order_alert.delay(order_id)
    from .tasks import order_placed_text

    order_placed_text.delay(order_id)
    from shops.services import schedule_first_order_check

    schedule_first_order_check(order_id)


def _downpayment_amount(total: Decimal) -> Decimal:
    """T2: the part paid to the shop's QR first; the rest is cash."""
    from .cod_limits import downpayment

    return min(downpayment(total), total)


def _redeem(order: Order, reward_id: int, customer) -> None:
    """T3: hold the points for a Balik Suki reward (one per order)."""
    from loyalty.models import Reward
    from loyalty.services import hold_for

    reward = (
        Reward.objects.select_related("product", "shop")
        .filter(pk=reward_id, shop=order.shop)
        .first()
    )
    if reward is None:
        raise PlacementError("This reward isn't available now.", field="reward")
    hold_for(order, reward, customer)
    order.reward = reward
    order.save(update_fields=["reward"])

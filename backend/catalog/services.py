"""Catalog rules: listing shops (S1-09.1) and managing products (S2-04.1).

list_area_shops() returns an area's approved shops, open ones first, each with
whether it can take an order now and a delivery fee estimate to the area
center. The fee comes from pricing (delivery_base_fee, delivery_per_km).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from django.db import transaction
from django.db.models import Prefetch

from pricing.delivery_fee import distance_km, fee_for_area

from .hours import closed_notice, effective_hours, is_open, local_now
from .models import Area, DailyCheckIn, Product, ProductOption, Shop


@dataclass(frozen=True)
class ListedShop:
    shop: Shop
    is_open: bool
    can_order: bool
    delivery_fee_estimate: Decimal
    opens: str | None
    closes: str | None
    notice: str
    # C6: shown in "Recommended for you" (the full list never changes).
    recommended: bool = False
    reason: str = ""


def lat_lng(point) -> tuple[float, float]:
    return (point.y, point.x)


def orderable_shop(shop: Shop, now: datetime | None = None) -> bool:
    """Approved, open now and in an area that is not paused."""
    return (
        shop.status == Shop.Status.APPROVED
        and not shop.area.paused
        and is_open(shop, now)
    )


def listed(shop: Shop, area: Area, now: datetime | None = None) -> ListedShop:
    open_now = is_open(shop, now)
    opens, closes, _closed = effective_hours(shop, now)
    return ListedShop(
        shop=shop,
        is_open=open_now,
        can_order=open_now and not area.paused,
        delivery_fee_estimate=fee_for_area(
            area, distance_km(lat_lng(shop.location), lat_lng(area.center))
        ),
        opens=opens.strftime("%H:%M") if opens else None,
        closes=closes.strftime("%H:%M") if closes else None,
        notice=closed_notice(shop, now),
    )


def customer_visible(shops):
    """Shops customers may see in lists and search: not the e2e/load test
    shops (owned by +63999 numbers) unless E2E_SHOW_TEST_SHOPS is on (F2)."""
    from django.conf import settings

    from core.test_numbers import TEST_PREFIX

    if getattr(settings, "E2E_SHOW_TEST_SHOPS", False):
        return shops
    return shops.exclude(owner__account__mobile__startswith=TEST_PREFIX)


def list_area_shops(area: Area, now: datetime | None = None) -> list[ListedShop]:
    shops = (
        customer_visible(Shop.objects.filter(area=area, status=Shop.Status.APPROVED))
        .select_related("category")
        .prefetch_related("hours", todays_checkins(now))
    )
    rows = [listed(shop, area, now) for shop in shops]
    return sorted(rows, key=lambda row: (not row.is_open, row.shop.name.lower()))


def todays_checkins(now: datetime | None = None) -> Prefetch:
    """Prefetch each shop's check-in for today, for catalog.hours."""
    return Prefetch(
        "checkins",
        queryset=DailyCheckIn.objects.filter(date=local_now(now).date()),
        to_attr="todays_checkins",
    )


def shop_page(shop: Shop, now: datetime | None = None) -> dict:
    """The public shop page: the shop card plus its products not archived."""
    products = shop.products.filter(archived=False).prefetch_related("options")
    return {"listed": listed(shop, shop.area, now), "products": list(products)}


def merchant_shop(user) -> Shop | None:
    """The shop someone works at (A6: owner, manager or staff; one at a time)."""
    return (
        Shop.objects.filter(members__user=user, members__active=True)
        .select_related("area", "category")
        .first()
    )


ROLE_RANK = {"staff": 1, "manager": 2, "owner": 3}


def shop_role(user, shop: Shop | None = None) -> str | None:
    """A6: the user's role at their shop (None when they work at none)."""
    from .models import ShopMember

    members = ShopMember.objects.filter(user=user, active=True)
    if shop is not None:
        members = members.filter(shop=shop)
    return members.values_list("role", flat=True).first()


def require_role(user, minimum: str) -> None:
    """A6: refuse (403) a member below `minimum` (staff < manager < owner)."""
    from rest_framework.exceptions import PermissionDenied

    role = shop_role(user)
    if role is not None and ROLE_RANK[role] < ROLE_RANK[minimum]:
        raise PermissionDenied(f"Only the shop's {minimum} can do this.")


def product_was_ordered(product: Product) -> bool:
    from orders.models import OrderItem

    return OrderItem.objects.filter(product=product).exists()


@transaction.atomic
def save_product(
    shop: Shop,
    values: dict,
    options: list[dict] | None,
    product: Product | None = None,
) -> Product:
    """Create or update a product; a given options list replaces the old one."""
    if product is None:
        product = Product(shop=shop)
    for field, value in values.items():
        setattr(product, field, value)
    product.save()
    if options is not None:
        product.options.all().delete()
        ProductOption.objects.bulk_create(
            ProductOption(product=product, **option) for option in options
        )
    return product


def delete_product(product: Product, was_ordered=product_was_ordered) -> None:
    """Remove a product, or archive it if any order already has it."""
    if was_ordered(product):
        product.archived = True
        product.save(update_fields=["archived"])
    else:
        product.delete()

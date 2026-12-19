"""Search shops and products in an area (S1-12.1).

Close spellings match through pg_trgm word similarity ("pansit" finds
"Pancit Canton"); plain substring matches always count too. Only approved
shops of the area and available, unarchived products are searched. Closed
shops are still returned, marked not orderable, like the home page.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from django.contrib.postgres.search import TrigramWordSimilarity
from django.db.models import Q, QuerySet

from .models import Area, Product, Shop
from .services import (
    ListedShop,
    customer_visible,
    listed,
    orderable_shop,
    todays_checkins,
)

# word_similarity of "pansit" in "pancit canton" is 0.57; unrelated words
# stay well under 0.3.
SIMILAR = 0.4
LIMIT = 50


@dataclass(frozen=True)
class FoundProduct:
    product: Product
    can_order: bool


def _matching(queryset: QuerySet, q: str, *fields: str) -> QuerySet:
    similarity = TrigramWordSimilarity(q, fields[0])
    contains = Q()
    for field in fields:
        contains |= Q(**{f"{field}__icontains": q})
    return (
        queryset.annotate(similarity=similarity)
        .filter(contains | Q(similarity__gte=SIMILAR))
        .order_by("-similarity", fields[0])
    )


def search(
    area: Area, q: str = "", category: str = "", now: datetime | None = None
) -> dict:
    q = q.strip()
    shops = customer_visible(
        Shop.objects.filter(area=area, status=Shop.Status.APPROVED)
    )
    if category:
        shops = shops.filter(category__slug=category)

    found_shops = shops.select_related("category", "area").prefetch_related(
        "hours", todays_checkins(now)
    )
    if q:
        found_shops = _matching(found_shops, q, "name", "description")
    shop_rows: list[ListedShop] = [
        listed(shop, area, now) for shop in found_shops[:LIMIT]
    ]
    if not q:
        shop_rows.sort(key=lambda row: (not row.is_open, row.shop.name.lower()))

    product_rows: list[FoundProduct] = []
    if q:
        products = Product.objects.filter(
            shop__in=shops, available=True, archived=False
        ).select_related("shop__area", "shop__category")
        products = products.prefetch_related("shop__hours")
        for product in _matching(products, q, "name")[:LIMIT]:
            product_rows.append(
                FoundProduct(
                    product=product, can_order=orderable_shop(product.shop, now)
                )
            )
    return {"shops": shop_rows, "products": product_rows}

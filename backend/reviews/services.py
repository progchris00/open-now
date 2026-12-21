"""C9: review rules and the order groups of the customer's Orders page."""

from __future__ import annotations

from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Avg, Count, Max, OuterRef, Q, QuerySet, Subquery
from django.utils import timezone

from audit.log import record
from orders.models import OPEN_STATUSES, Order, OrderStatusHistory
from settings_store.cache import get_setting

from .models import Review

CANCELLED = ("cancelled", "rejected", "failed", "not_collected")
EDIT_HOURS = 24


class ReviewError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _with_delivered_at(orders: QuerySet[Order]) -> QuerySet[Order]:
    last = (
        OrderStatusHistory.objects.filter(order=OuterRef("pk"), status="delivered")
        .order_by("-changed_at")
        .values("changed_at")[:1]
    )
    return orders.annotate(delivered_at=Subquery(last))


def group(orders: QuerySet[Order], name: str) -> QuerySet[Order]:
    if name == "active":
        return orders.filter(status__in=OPEN_STATUSES)
    if name == "delivered":
        return orders.filter(status="delivered")
    if name == "cancelled":
        return orders.filter(status__in=CANCELLED)
    if name == "to_review":
        since = timezone.now() - timedelta(days=int(get_setting("review_window_days")))
        return _with_delivered_at(
            orders.filter(status="delivered", review__isnull=True)
        ).filter(delivered_at__gte=since)
    return orders


def _delivered_at(order: Order):
    return order.status_history.filter(status="delivered").aggregate(
        last=Max("changed_at")
    )["last"]


def add_review(order: Order, *, shop_rating, rider_rating, comment) -> Review:
    if order.status != "delivered":
        raise ReviewError("not_delivered", "Only delivered orders can be reviewed.")
    if hasattr(order, "review"):
        raise ReviewError("already_reviewed", "You already reviewed this order.")
    days = int(get_setting("review_window_days"))
    delivered = _delivered_at(order)
    if delivered and timezone.now() - delivered > timedelta(days=days):
        raise ReviewError(
            "review_window_over", f"Reviews are open for {days} days after delivery."
        )
    return Review.objects.create(
        order=order,
        shop_rating=shop_rating,
        rider_rating=rider_rating if order.rider_id else None,
        comment=comment.strip(),
    )


def edit_review(review: Review, values: dict) -> Review:
    late = timezone.now() - review.created_at > timedelta(hours=EDIT_HOURS)
    if review.edited_at is not None or late:
        raise ReviewError(
            "edit_not_allowed", "A review can be changed once, within a day."
        )
    for key, value in values.items():
        setattr(review, key, value.strip() if isinstance(value, str) else value)
    review.edited_at = timezone.now()
    review.save()
    return review


def reply(review: Review, text: str, by) -> Review:
    if review.shop_reply:
        raise ReviewError("already_replied", "The shop already replied.")
    review.shop_reply = text.strip()
    review.replied_at = timezone.now()
    review.save(update_fields=["shop_reply", "replied_at"])
    record(who=by, what="review.replied", target=review)
    return review


def hide(review: Review, reason: str, by) -> Review:
    review.hidden = True
    review.hidden_reason = reason.strip()
    review.hidden_by = by
    review.save(update_fields=["hidden", "hidden_reason", "hidden_by"])
    record(who=by, what="review.hidden", target=review, after={"reason": reason})
    return review


def one_decimal(value) -> str | None:
    if value is None:
        return None
    return str(Decimal(value).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def shop_summary(shop) -> dict:
    visible = Review.objects.filter(order__shop=shop, hidden=False)
    stats = visible.aggregate(average=Avg("shop_rating"), count=Count("pk"))
    enough = stats["count"] >= int(get_setting("review_min_count"))
    return {
        "average": one_decimal(stats["average"]) if enough else None,
        "count": stats["count"] if enough else None,
        "reviews": visible.select_related("order__customer__account")[:20],
    }


def rider_summary(rider) -> dict:
    stats = Review.objects.filter(
        Q(order__rider=rider) & Q(rider_rating__isnull=False)
    ).aggregate(average=Avg("rider_rating"), count=Count("pk"))
    return {"average": one_decimal(stats["average"]), "count": stats["count"]}


def short_name(order: Order) -> str:
    """First name and last initial: "Ana Cruz" -> "Ana C."."""
    account = getattr(order.customer, "account", None)
    parts = (account.name if account else "").split()
    if not parts:
        return "Customer"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0]}."


def add_item_reviews(review: Review, items: list[dict]) -> None:
    """V1: items must be on the review's order; the T3 reward is never rated."""
    from .models import ItemReview

    lines = {line.pk: line for line in review.order.items.all()}
    for entry in items:
        line = lines[entry["order_item_id"]]
        if line.product_id is None:
            continue
        ItemReview.objects.create(
            review=review,
            order_item=line,
            product_id=line.product_id,
            rating=entry["rating"],
            comment=entry.get("comment", "").strip(),
        )


def product_summary(product) -> dict:
    from .models import ItemReview

    visible = ItemReview.objects.filter(product=product, review__hidden=False)
    stats = visible.aggregate(average=Avg("rating"), count=Count("pk"))
    enough = stats["count"] >= int(get_setting("review_min_count"))
    return {
        "average": one_decimal(stats["average"]) if enough else None,
        "count": stats["count"] if enough else None,
        "reviews": [
            {
                "id": row.pk,
                "name": short_name(row.review.order),
                "rating": row.rating,
                "comment": row.comment,
                "created_at": row.created_at,
            }
            for row in visible.select_related("review__order__customer__account")[:10]
        ],
    }


def product_ratings(shop) -> list[dict]:
    from .models import ItemReview

    rows = (
        ItemReview.objects.filter(product__shop=shop, review__hidden=False)
        .values("product_id", "product__name")
        .annotate(average=Avg("rating"), count=Count("pk"))
        .order_by("product__name")
    )
    return [
        {
            "product_id": row["product_id"],
            "name": row["product__name"],
            "average": one_decimal(row["average"]),
            "count": row["count"],
        }
        for row in rows
    ]

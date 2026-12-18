"""UI2: what the final admin UI needs: badge counts and the reviews list."""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from billing.models import MonthlyBill
from catalog.models import Shop
from orders.models import Order
from reviews.models import Review
from reviews.services import short_name
from riders.models import Rider
from support.models import Complaint

from .money_views import PAGE_PARAM, page_of, payments_needing_admin


class CountsSerializer(serializers.Serializer):
    approvals = serializers.IntegerField()
    # UI27-1: the two kinds apart (approvals is their sum).
    shops_pending = serializers.IntegerField()
    riders_pending = serializers.IntegerField()
    needs_rider = serializers.IntegerField()
    complaints = serializers.IntegerField()
    payments = serializers.IntegerField()
    bills_overdue = serializers.IntegerField()
    # UI36-6: the queues this admin's role can act on (all for Full, none
    # for Viewer). Every number above is still sent to everyone.
    mine = serializers.ListField(child=serializers.CharField())


# UI36-6: which capability acts on which queue.
QUEUE_CAP = {
    "shops_pending": "approvals",
    "riders_pending": "approvals",
    "approvals": "approvals",
    "needs_rider": "dispatch",
    "complaints": "complaints",
    "payments": "money",
    "bills_overdue": "money",
}


def queues_for(user) -> list[str]:
    from accounts.permissions import admin_access
    from accounts.roles import caps_of

    role = admin_access(user)
    if role == "full":
        return list(QUEUE_CAP)
    caps = caps_of(role)
    return [key for key, cap in QUEUE_CAP.items() if cap in caps]


class AdminCountsView(APIView):
    """Waiting work, for the sidebar badges and the dashboard tiles."""

    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminCounts", responses={200: CountsSerializer})
    def get(self, request):
        shops_pending = Shop.objects.filter(status=Shop.Status.PENDING).count()
        riders_pending = Rider.objects.filter(status=Rider.Status.PENDING).count()
        data = {
            "approvals": shops_pending + riders_pending,
            "shops_pending": shops_pending,
            "riders_pending": riders_pending,
            "needs_rider": Order.objects.filter(
                needs_dispatch=True, rider__isnull=True, status=Order.Status.READY
            ).count(),
            "complaints": Complaint.objects.filter(
                status=Complaint.Status.OPEN
            ).count(),
            "payments": payments_needing_admin().count(),
            "bills_overdue": MonthlyBill.objects.filter(
                status=MonthlyBill.Status.OPEN, due_date__lt=timezone.localdate()
            ).count(),
            "mine": queues_for(request.user),
        }
        return Response(CountsSerializer(data).data)


class AdminReviewSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    order_id = serializers.IntegerField()
    shop_name = serializers.CharField()
    name = serializers.CharField()
    shop_rating = serializers.IntegerField()
    rider_rating = serializers.IntegerField(allow_null=True)
    comment = serializers.CharField(allow_blank=True)
    shop_reply = serializers.CharField(allow_blank=True)
    hidden = serializers.BooleanField()
    hidden_reason = serializers.CharField(allow_blank=True)
    created_at = serializers.DateTimeField()


class AdminReviewPageSerializer(serializers.Serializer):
    results = AdminReviewSerializer(many=True)
    next_page = serializers.IntegerField(allow_null=True)
    # UI23-2: every matching review, not just this page.
    count = serializers.IntegerField()


def filtered_reviews(request, reviews):
    """UI23-2: ?show=all|low|no_reply|hidden, ?stars=1-5, ?q= and dates."""
    from django.db.models import Q

    params = request.query_params
    show = params.get("show")
    hidden = params.get("hidden")
    if show == "hidden" or hidden == "1":
        reviews = reviews.filter(hidden=True)
    else:
        reviews = reviews.filter(hidden=False) if show or hidden == "0" else reviews
        if show == "low":
            reviews = reviews.filter(shop_rating__lte=2)
        elif show == "no_reply":
            reviews = reviews.filter(shop_reply="")
    stars = params.get("stars", "")
    if stars in {"1", "2", "3", "4", "5"}:
        reviews = reviews.filter(shop_rating=int(stars))
    q = (params.get("q") or "").strip().lstrip("#")
    if q:
        match = Q(order__shop__name__icontains=q) | Q(comment__icontains=q)
        if q.isdigit():
            match |= Q(order_id=int(q))
        reviews = reviews.filter(match)
    for key, lookup in (
        ("start", "created_at__date__gte"),
        ("end", "created_at__date__lte"),
    ):
        value = params.get(key, "")
        try:
            from datetime import date

            reviews = reviews.filter(**{lookup: date.fromisoformat(value)})
        except ValueError:
            pass
    return reviews


class AdminReviewsView(APIView):
    """Every review, newest first; ?hidden=1 for the hidden ones."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReviews",
        parameters=[
            OpenApiParameter("hidden", int, required=False),
            OpenApiParameter("show", str, required=False),
            OpenApiParameter("stars", int, required=False),
            OpenApiParameter("q", str, required=False),
            OpenApiParameter("start", str, required=False),
            OpenApiParameter("end", str, required=False),
            PAGE_PARAM,
        ],
        responses={200: AdminReviewPageSerializer},
    )
    def get(self, request):
        reviews = Review.objects.select_related(
            "order__shop", "order__customer__account"
        ).order_by("-created_at", "-pk")
        reviews = filtered_reviews(request, reviews)
        rows, next_page = page_of(request, reviews)
        results = [
            {
                "id": review.pk,
                "order_id": review.order_id,
                "shop_name": review.order.shop.name,
                "name": short_name(review.order),
                "shop_rating": review.shop_rating,
                "rider_rating": review.rider_rating,
                "comment": review.comment,
                "shop_reply": review.shop_reply,
                "hidden": review.hidden,
                "hidden_reason": review.hidden_reason,
                "created_at": review.created_at,
            }
            for review in rows
        ]
        return Response(
            AdminReviewPageSerializer(
                {"results": results, "next_page": next_page, "count": reviews.count()}
            ).data
        )


class ReviewSummarySerializer(serializers.Serializer):
    shop_average = serializers.FloatField(allow_null=True)
    rider_average = serializers.FloatField(allow_null=True)
    week = serializers.IntegerField()
    low = serializers.IntegerField()
    hidden = serializers.IntegerField()
    no_reply = serializers.IntegerField()
    all = serializers.IntegerField()
    by_stars = serializers.DictField(child=serializers.IntegerField())


class AdminReviewSummaryView(APIView):
    """UI23-2: the Reviews tiles and Show counts (shown reviews; 30 days for
    the averages and low ratings)."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReviewSummary", responses={200: ReviewSummarySerializer}
    )
    def get(self, request):
        from datetime import timedelta

        from django.db.models import Avg, Count
        from django.utils import timezone

        now = timezone.now()
        shown = Review.objects.filter(hidden=False)
        recent = shown.filter(created_at__gte=now - timedelta(days=30))
        averages = recent.aggregate(s=Avg("shop_rating"), r=Avg("rider_rating"))
        stars = dict(
            shown.values_list("shop_rating")
            .annotate(n=Count("pk"))
            .values_list("shop_rating", "n")
        )
        return Response(
            ReviewSummarySerializer(
                {
                    "shop_average": round(averages["s"], 1) if averages["s"] else None,
                    "rider_average": round(averages["r"], 1) if averages["r"] else None,
                    "week": shown.filter(
                        created_at__gte=now - timedelta(days=7)
                    ).count(),
                    "low": recent.filter(shop_rating__lte=2).count(),
                    "hidden": Review.objects.filter(hidden=True).count(),
                    "no_reply": shown.filter(shop_reply="").count(),
                    "all": shown.count(),
                    "by_stars": {str(n): stars.get(n, 0) for n in range(1, 6)},
                }
            ).data
        )

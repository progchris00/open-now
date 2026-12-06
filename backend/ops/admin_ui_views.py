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
    needs_rider = serializers.IntegerField()
    complaints = serializers.IntegerField()
    payments = serializers.IntegerField()
    bills_overdue = serializers.IntegerField()


class AdminCountsView(APIView):
    """Waiting work, for the sidebar badges and the dashboard tiles."""

    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminCounts", responses={200: CountsSerializer})
    def get(self, request):
        data = {
            "approvals": Shop.objects.filter(status=Shop.Status.PENDING).count()
            + Rider.objects.filter(status=Rider.Status.PENDING).count(),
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


class AdminReviewsView(APIView):
    """Every review, newest first; ?hidden=1 for the hidden ones."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReviews",
        parameters=[OpenApiParameter("hidden", int, required=False), PAGE_PARAM],
        responses={200: AdminReviewPageSerializer},
    )
    def get(self, request):
        reviews = Review.objects.select_related(
            "order__shop", "order__customer__account"
        ).order_by("-created_at", "-pk")
        hidden = request.query_params.get("hidden")
        if hidden in ("0", "1"):
            reviews = reviews.filter(hidden=hidden == "1")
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
            AdminReviewPageSerializer({"results": results, "next_page": next_page}).data
        )

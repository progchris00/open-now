"""C9: review endpoints for customers, shops, riders and admins."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanOrder, IsAdmin, IsMerchant, IsRider
from catalog.models import Shop

from . import services
from .models import Review


class CodeErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


def refused(error: services.ReviewError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=status.HTTP_409_CONFLICT
    )


class ReviewInputSerializer(serializers.Serializer):
    shop_rating = serializers.IntegerField(min_value=1, max_value=5)
    rider_rating = serializers.IntegerField(
        min_value=1, max_value=5, required=False, allow_null=True
    )
    comment = serializers.CharField(max_length=500, required=False, allow_blank=True)


class ItemRatingInputSerializer(serializers.Serializer):
    order_item_id = serializers.IntegerField()
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(max_length=300, required=False, allow_blank=True)


class ReviewCreateSerializer(ReviewInputSerializer):
    # V1: ratings for the items of this order.
    items = ItemRatingInputSerializer(many=True, required=False)


class MyReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = [
            "id",
            "shop_rating",
            "rider_rating",
            "comment",
            "created_at",
            "edited_at",
            "shop_reply",
        ]


class PublicReviewSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "name", "shop_rating", "comment", "shop_reply", "created_at"]

    def get_name(self, review) -> str:
        return services.short_name(review.order)


class ShopReviewsSerializer(serializers.Serializer):
    average = serializers.CharField(allow_null=True)
    count = serializers.IntegerField(allow_null=True)
    reviews = PublicReviewSerializer(many=True)


class RatingSerializer(serializers.Serializer):
    average = serializers.CharField(allow_null=True)
    count = serializers.IntegerField()


class OrderReviewView(APIView):
    permission_classes = [CanOrder]

    def _order(self, request, id):
        from orders.customer_views import customer_orders

        return get_object_or_404(customer_orders(request.user), pk=id)

    @extend_schema(
        operation_id="reviewOrder",
        request=ReviewCreateSerializer,
        responses={201: MyReviewSerializer, 409: CodeErrorSerializer},
    )
    def post(self, request, id: int):
        from django.db import transaction

        order = self._order(request, id)
        body = ReviewCreateSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        items = body.validated_data.get("items", [])
        on_order = set(order.items.values_list("pk", flat=True))
        ids = [entry["order_item_id"] for entry in items]
        if len(set(ids)) != len(ids) or not set(ids) <= on_order:
            return Response(
                {"items": ["Rate only the items of this order, once each."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            with transaction.atomic():
                review = services.add_review(
                    order,
                    shop_rating=body.validated_data["shop_rating"],
                    rider_rating=body.validated_data.get("rider_rating"),
                    comment=body.validated_data.get("comment", ""),
                )
                services.add_item_reviews(review, items)
        except services.ReviewError as error:
            return refused(error)
        return Response(MyReviewSerializer(review).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        operation_id="editOrderReview",
        request=ReviewInputSerializer(partial=True),
        responses={200: MyReviewSerializer, 409: CodeErrorSerializer},
    )
    def patch(self, request, id: int):
        order = self._order(request, id)
        review = get_object_or_404(Review, order=order)
        body = ReviewInputSerializer(data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        try:
            review = services.edit_review(review, body.validated_data)
        except services.ReviewError as error:
            return refused(error)
        return Response(MyReviewSerializer(review).data)


class ShopReviewsView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="listShopReviews", responses={200: ShopReviewsSerializer}
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        return Response(ShopReviewsSerializer(services.shop_summary(shop)).data)


class ReplySerializer(serializers.Serializer):
    reply = serializers.CharField(max_length=500)


class MerchantReviewsView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="listMerchantReviews",
        responses={200: PublicReviewSerializer(many=True)},
    )
    def get(self, request):
        from catalog.services import merchant_shop

        rows = Review.objects.filter(
            order__shop=merchant_shop(request.user), hidden=False
        ).select_related("order__customer__account")[:50]
        return Response(PublicReviewSerializer(rows, many=True).data)


class MerchantReplyView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="replyToReview",
        request=ReplySerializer,
        responses={200: PublicReviewSerializer, 409: CodeErrorSerializer},
    )
    def post(self, request, id: int):
        from catalog.services import merchant_shop

        review = get_object_or_404(
            Review, pk=id, order__shop=merchant_shop(request.user)
        )
        body = ReplySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            review = services.reply(review, body.validated_data["reply"], request.user)
        except services.ReviewError as error:
            return refused(error)
        return Response(PublicReviewSerializer(review).data)


class HideSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)


class AdminHideView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminHideReview", request=HideSerializer, responses={200: None}
    )
    def post(self, request, id: int):
        review = get_object_or_404(Review, pk=id)
        body = HideSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        services.hide(review, body.validated_data["reason"], request.user)
        return Response({"hidden": True})


class RiderRatingView(APIView):
    permission_classes = [IsRider]

    @extend_schema(operation_id="getMyRiderRating", responses={200: RatingSerializer})
    def get(self, request):
        from riders.models import Rider

        rider = get_object_or_404(Rider, user=request.user)
        return Response(RatingSerializer(services.rider_summary(rider)).data)


class OrderCountsSerializer(serializers.Serializer):
    to_review = serializers.IntegerField()


class OrderCountsView(APIView):
    permission_classes = [CanOrder]

    @extend_schema(operation_id="myOrderCounts", responses={200: OrderCountsSerializer})
    def get(self, request):
        from orders.customer_views import customer_orders

        return Response(
            {
                "to_review": services.group(
                    customer_orders(request.user), "to_review"
                ).count()
            }
        )


class ItemReviewOutSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    rating = serializers.IntegerField()
    comment = serializers.CharField()
    created_at = serializers.DateTimeField()


class ProductReviewsSerializer(serializers.Serializer):
    average = serializers.CharField(allow_null=True)
    count = serializers.IntegerField(allow_null=True)
    reviews = ItemReviewOutSerializer(many=True)


class ProductReviewsView(APIView):
    """V1: shown on the item when a customer opens it (UI in a later round)."""

    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="listProductReviews", responses={200: ProductReviewsSerializer}
    )
    def get(self, request, id: int):
        from catalog.models import Product

        product = get_object_or_404(Product, pk=id, archived=False)
        return Response(
            ProductReviewsSerializer(services.product_summary(product)).data
        )


class ProductRatingSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    name = serializers.CharField()
    average = serializers.CharField()
    count = serializers.IntegerField()


class MerchantProductRatingsView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantProductRatings",
        responses={200: ProductRatingSerializer(many=True)},
    )
    def get(self, request):
        from catalog.services import merchant_shop

        return Response(services.product_ratings(merchant_shop(request.user)))

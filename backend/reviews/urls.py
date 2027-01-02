from django.urls import path

from . import views

urlpatterns = [
    path("orders/counts", views.OrderCountsView.as_view(), name="order-counts"),
    path(
        "orders/<int:id>/review", views.OrderReviewView.as_view(), name="order-review"
    ),
    path(
        "shops/<int:id>/reviews", views.ShopReviewsView.as_view(), name="shop-reviews"
    ),
    path(
        "merchant/reviews", views.MerchantReviewsView.as_view(), name="merchant-reviews"
    ),
    path(
        "merchant/reviews/<int:id>/reply",
        views.MerchantReplyView.as_view(),
        name="merchant-review-reply",
    ),
    path(
        "admin/reviews/<int:id>/hide", views.AdminHideView.as_view(), name="review-hide"
    ),
    path("rider/rating", views.RiderRatingView.as_view(), name="rider-rating"),
    path(
        "products/<int:id>/reviews",
        views.ProductReviewsView.as_view(),
        name="product-reviews",
    ),
    path(
        "merchant/products/ratings",
        views.MerchantProductRatingsView.as_view(),
        name="merchant-product-ratings",
    ),
]

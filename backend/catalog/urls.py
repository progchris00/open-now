from django.urls import path

from .views import (
    AreaListView,
    CategoryListView,
    MerchantProductDetailView,
    MerchantProductListView,
    MerchantProductPhotoView,
    SearchView,
    ShopDetailView,
    ShopListView,
)

urlpatterns = [
    path("areas", AreaListView.as_view(), name="areas"),
    path("categories", CategoryListView.as_view(), name="categories"),
    path("search", SearchView.as_view(), name="search"),
    path("shops", ShopListView.as_view(), name="shops"),
    path("shops/<int:id>", ShopDetailView.as_view(), name="shop"),
    path(
        "merchant/products", MerchantProductListView.as_view(), name="merchant-products"
    ),
    path(
        "merchant/products/<int:id>",
        MerchantProductDetailView.as_view(),
        name="merchant-product",
    ),
    path(
        "merchant/products/<int:id>/photo",
        MerchantProductPhotoView.as_view(),
        name="merchant-product-photo",
    ),
]

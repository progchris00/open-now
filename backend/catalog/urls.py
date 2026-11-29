from django.urls import path

from .views import (
    AreaListView,
    CategoryListView,
    MerchantProductDetailView,
    MerchantProductListView,
    MerchantShopView,
    ShopDetailView,
    ShopListView,
)

urlpatterns = [
    path("areas", AreaListView.as_view(), name="areas"),
    path("categories", CategoryListView.as_view(), name="categories"),
    path("shops", ShopListView.as_view(), name="shops"),
    path("shops/<int:id>", ShopDetailView.as_view(), name="shop"),
    path("merchant/shop", MerchantShopView.as_view(), name="merchant-shop"),
    path(
        "merchant/products", MerchantProductListView.as_view(), name="merchant-products"
    ),
    path(
        "merchant/products/<int:id>",
        MerchantProductDetailView.as_view(),
        name="merchant-product",
    ),
]

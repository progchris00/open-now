from django.urls import path

from .preference_views import PreferencesView, SkipPreferencesView
from .views import (
    AreaBarangaysView,
    AreaListView,
    AreaLocateView,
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
    path("areas/locate", AreaLocateView.as_view(), name="area-locate"),
    path(
        "areas/<int:id>/barangays", AreaBarangaysView.as_view(), name="area-barangays"
    ),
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
    path("me/preferences", PreferencesView.as_view(), name="preferences"),
    path("me/preferences/skip", SkipPreferencesView.as_view(), name="preferences-skip"),
]

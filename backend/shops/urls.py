from django.urls import path

from .views import IdPhotoView, MerchantShopView

urlpatterns = [
    path("merchant/shop", MerchantShopView.as_view(), name="merchant-shop"),
    path(
        "merchant/shop/id-photo", IdPhotoView.as_view(), name="merchant-shop-id-photo"
    ),
]

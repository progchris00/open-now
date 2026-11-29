from django.urls import path

from .hours_views import CheckInView, HoursView
from .views import IdPhotoView, MerchantShopView

urlpatterns = [
    path("merchant/shop", MerchantShopView.as_view(), name="merchant-shop"),
    path(
        "merchant/shop/id-photo", IdPhotoView.as_view(), name="merchant-shop-id-photo"
    ),
    path("merchant/hours", HoursView.as_view(), name="merchant-hours"),
    path("merchant/checkin", CheckInView.as_view(), name="merchant-checkin"),
]

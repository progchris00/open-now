from django.urls import path

from . import profile_views as pv
from . import staff_views
from .admin_views import (
    AdminApproveShopView,
    AdminShopDetailView,
    AdminShopIdPhotoView,
    AdminShopListView,
    AdminShopStatusView,
)
from .hours_views import CheckInView, ClosureDetailView, ClosuresView, HoursView
from .views import IdPhotoView, MerchantShopView, ShopDiscountView, ShopPhotoView

urlpatterns = [
    path("merchant/shop", MerchantShopView.as_view(), name="merchant-shop"),
    path(
        "merchant/shop/id-photo", IdPhotoView.as_view(), name="merchant-shop-id-photo"
    ),
    path("merchant/shop/photo", ShopPhotoView.as_view(), name="merchant-shop-photo"),
    path(
        "merchant/shop/discount",
        ShopDiscountView.as_view(),
        name="merchant-shop-discount",
    ),
    path("merchant/hours", HoursView.as_view(), name="merchant-hours"),
    path("merchant/checkin", CheckInView.as_view(), name="merchant-checkin"),
    path("admin/shops", AdminShopListView.as_view(), name="admin-shops"),
    path("admin/shops/<int:id>", AdminShopDetailView.as_view(), name="admin-shop"),
    path(
        "admin/shops/<int:id>/id-photo",
        AdminShopIdPhotoView.as_view(),
        name="admin-shop-id-photo",
    ),
    path(
        "admin/shops/<int:id>/approve",
        AdminApproveShopView.as_view(),
        name="admin-shop-approve",
    ),
    path(
        "admin/shops/<int:id>/status",
        AdminShopStatusView.as_view(),
        name="admin-shop-status",
    ),
    path(
        "admin/shops/<int:id>/staff",
        staff_views.AdminShopStaffView.as_view(),
        name="admin-shop-staff",
    ),
    path(
        "admin/shops/<int:id>/staff/<int:member>",
        staff_views.AdminShopMemberView.as_view(),
        name="admin-shop-member",
    ),
    path(
        "merchant/staff", staff_views.MerchantStaffView.as_view(), name="merchant-staff"
    ),
    path(
        "merchant/staff/<int:member>/disable",
        staff_views.MerchantDisableStaffView.as_view(),
        name="merchant-staff-disable",
    ),
    path("merchant/profile", pv.ProfileView.as_view(), name="merchant-profile"),
    path(
        "merchant/profile/progress",
        pv.ProfileProgressView.as_view(),
        name="merchant-profile-progress",
    ),
    path(
        "merchant/documents", pv.MerchantDocumentsView.as_view(), name="merchant-docs"
    ),
    path(
        "merchant/documents/<int:id>/file",
        pv.MerchantDocumentFileView.as_view(),
        name="merchant-doc-file",
    ),
    path(
        "admin/shops/<int:id>/documents",
        pv.AdminShopDocumentsView.as_view(),
        name="admin-shop-docs",
    ),
    path(
        "admin/documents/<int:id>/file",
        pv.AdminDocumentFileView.as_view(),
        name="admin-doc-file",
    ),
    path(
        "admin/documents/<int:id>/review",
        pv.AdminReviewDocumentView.as_view(),
        name="admin-doc-review",
    ),
    path(
        "admin/shops/<int:id>/name",
        pv.AdminShopNameView.as_view(),
        name="admin-shop-name",
    ),
    path("merchant/closures", ClosuresView.as_view(), name="merchant-closures"),
    path(
        "merchant/closures/<str:day>",
        ClosureDetailView.as_view(),
        name="merchant-closure",
    ),
]

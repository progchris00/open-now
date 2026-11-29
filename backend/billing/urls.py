from django.urls import path

from .views import AdminBillPaymentView, AdminBillsView, MerchantBillsView

urlpatterns = [
    path("merchant/bills", MerchantBillsView.as_view(), name="merchant-bills"),
    path("admin/bills", AdminBillsView.as_view(), name="admin-bills"),
    path(
        "admin/bills/<int:id>/payments",
        AdminBillPaymentView.as_view(),
        name="admin-bill-payments",
    ),
]

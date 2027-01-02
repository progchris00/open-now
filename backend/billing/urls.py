from django.urls import path

from .views import (
    AdminBillPaymentView,
    AdminBillsView,
    AdminIncomeOrdersView,
    AdminIncomeView,
    MerchantBillsView,
)

urlpatterns = [
    path("merchant/bills", MerchantBillsView.as_view(), name="merchant-bills"),
    path("admin/bills", AdminBillsView.as_view(), name="admin-bills"),
    path("admin/bills/income", AdminIncomeView.as_view(), name="admin-income"),
    path(
        "admin/bills/income/<int:shop_id>/orders",
        AdminIncomeOrdersView.as_view(),
        name="admin-income-orders",
    ),
    path(
        "admin/bills/<int:id>/payments",
        AdminBillPaymentView.as_view(),
        name="admin-bill-payments",
    ),
]

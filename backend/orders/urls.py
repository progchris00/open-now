from django.urls import path

from . import limit_views
from . import payment_views as pv
from .customer_views import (
    ApproveChangeView,
    CancelOrderView,
    ConfirmOrderView,
    DeclineChangeView,
    OrderDetailView,
    OrderListView,
    QuoteView,
    ResendOrderCodeView,
)
from .merchant_views import (
    MerchantOrderDetailView,
    MerchantOrderListView,
    ProposeChangeView,
    UndoOrderStepView,
)
from .records_views import MerchantRecordsCsvView, MerchantRecordsView
from .views import AcceptOrderView, PreparingOrderView, ReadyOrderView, RejectOrderView

urlpatterns = [
    path("me/cod-limit", limit_views.CodLimitView.as_view(), name="cod-limit"),
    path(
        "merchant/order-rules", limit_views.OrderRulesView.as_view(), name="order-rules"
    ),
    path(
        "admin/reports/refusals",
        limit_views.RefusalsReportView.as_view(),
        name="refusals-report",
    ),
    path("orders/quote", QuoteView.as_view(), name="order-quote"),
    path("orders", OrderListView.as_view(), name="orders"),
    path("orders/<int:id>", OrderDetailView.as_view(), name="order"),
    path("orders/<int:id>/cancel", CancelOrderView.as_view(), name="order-cancel"),
    path("orders/<int:id>/confirm", ConfirmOrderView.as_view(), name="order-confirm"),
    path(
        "orders/<int:id>/resend-code",
        ResendOrderCodeView.as_view(),
        name="order-resend-code",
    ),
    path(
        "orders/<int:id>/changes/<int:cid>/approve",
        ApproveChangeView.as_view(),
        name="order-change-approve",
    ),
    path(
        "orders/<int:id>/changes/<int:cid>/decline",
        DeclineChangeView.as_view(),
        name="order-change-decline",
    ),
    path("merchant/orders", MerchantOrderListView.as_view(), name="merchant-orders"),
    path("merchant/records", MerchantRecordsView.as_view(), name="merchant-records"),
    path(
        "merchant/records.csv",
        MerchantRecordsCsvView.as_view(),
        name="merchant-records-csv",
    ),
    path(
        "merchant/orders/<int:id>/changes",
        ProposeChangeView.as_view(),
        name="merchant-order-changes",
    ),
    path(
        "merchant/orders/<int:id>",
        MerchantOrderDetailView.as_view(),
        name="merchant-order",
    ),
    path(
        "merchant/orders/<int:id>/undo",
        UndoOrderStepView.as_view(),
        name="merchant-order-undo",
    ),
    path(
        "merchant/orders/<int:id>/preparing",
        PreparingOrderView.as_view(),
        name="merchant-order-preparing",
    ),
    path(
        "merchant/orders/<int:id>/ready",
        ReadyOrderView.as_view(),
        name="merchant-order-ready",
    ),
    path(
        "merchant/orders/<int:id>/accept",
        AcceptOrderView.as_view(),
        name="merchant-order-accept",
    ),
    path(
        "merchant/orders/<int:id>/reject",
        RejectOrderView.as_view(),
        name="merchant-order-reject",
    ),
    # P1: online payment to the shop's own QR.
    path("orders/<int:id>/pay", pv.PayView.as_view(), name="order-pay"),
    path("orders/<int:id>/payment-qr", pv.OrderQrView.as_view(), name="order-qr"),
    path(
        "merchant/orders/<int:id>/payment-received",
        pv.PaymentReceivedView.as_view(),
        name="merchant-payment-received",
    ),
    path(
        "merchant/orders/<int:id>/payment-not-received",
        pv.PaymentNotReceivedView.as_view(),
        name="merchant-payment-not-received",
    ),
    path(
        "merchant/orders/<int:id>/refund",
        pv.RefundView.as_view(),
        name="merchant-refund",
    ),
    path(
        "merchant/orders/<int:id>/payment-proof",
        pv.PaymentProofView.as_view(),
        name="merchant-payment-proof",
    ),
    path("merchant/payment-qrs", pv.QrListView.as_view(), name="payment-qrs"),
    path("merchant/payment-qrs/code", pv.QrCodeView.as_view(), name="payment-qr-code"),
    path(
        "merchant/payment-qrs/<int:id>/file",
        pv.QrFileView.as_view(),
        name="payment-qr-file",
    ),
    path("admin/payment-qrs", pv.AdminQrListView.as_view(), name="admin-payment-qrs"),
    path(
        "admin/payment-qrs/<int:id>/file",
        pv.AdminQrFileView.as_view(),
        name="admin-payment-qr-file",
    ),
    path(
        "admin/payment-qrs/<int:id>/review",
        pv.AdminQrReviewView.as_view(),
        name="admin-payment-qr-review",
    ),
]

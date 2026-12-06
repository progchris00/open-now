from django.urls import path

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
]

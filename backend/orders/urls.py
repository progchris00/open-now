from django.urls import path

from .customer_views import OrderDetailView, OrderListView, QuoteView
from .views import AcceptOrderView, RejectOrderView

urlpatterns = [
    path("orders/quote", QuoteView.as_view(), name="order-quote"),
    path("orders", OrderListView.as_view(), name="orders"),
    path("orders/<int:id>", OrderDetailView.as_view(), name="order"),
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

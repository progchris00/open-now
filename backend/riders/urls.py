from django.urls import path

from . import delivery_views, history_views, rider_page, task_views, views

urlpatterns = [
    path("rider/signup", views.SignUpView.as_view(), name="rider-signup"),
    path("rider/me", views.MeView.as_view(), name="rider-me"),
    path("rider/submit", views.SubmitView.as_view(), name="rider-submit"),
    path("rider/earnings", views.EarningsView.as_view(), name="rider-earnings"),
    path("rider/photos/<str:kind>", views.PhotoView.as_view(), name="rider-photo"),
    path(
        "rider/orientation", views.OrientationView.as_view(), name="rider-orientation"
    ),
    path("rider/online", views.OnlineView.as_view(), name="rider-online"),
    path("rider/offline", views.OfflineView.as_view(), name="rider-offline"),
    path("rider/location", views.LocationView.as_view(), name="rider-location"),
    path("rider/offer", task_views.CurrentOfferView.as_view(), name="rider-offer"),
    path(
        "rider/offers/<int:id>/accept",
        task_views.AcceptOfferView.as_view(),
        name="rider-offer-accept",
    ),
    path(
        "rider/offers/<int:id>/decline",
        task_views.DeclineOfferView.as_view(),
        name="rider-offer-decline",
    ),
    path("rider/task", task_views.CurrentTaskView.as_view(), name="rider-task"),
    # UI39-4: the rider's own order history.
    path("rider/orders", history_views.RiderOrdersView.as_view(), name="rider-orders"),
    path(
        "rider/orders/<int:id>",
        history_views.RiderOrderDetailView.as_view(),
        name="rider-order-detail",
    ),
    path(
        "rider/orders/<int:id>/photo/<str:kind>",
        history_views.RiderOrderPhotoView.as_view(),
        name="rider-order-photo",
    ),
    path(
        "rider/orders/<int:id>/route",
        task_views.RouteView.as_view(),
        name="rider-route",
    ),
    path(
        "rider/orders/<int:id>/pickup",
        delivery_views.PickupView.as_view(),
        name="rider-pickup",
    ),
    path(
        "rider/orders/<int:id>/pickup-photo",
        delivery_views.PickupPhotoView.as_view(),
        name="rider-pickup-photo",
    ),
    path(
        "rider/orders/<int:id>/delivery-photo",
        delivery_views.DeliveryPhotoView.as_view(),
        name="rider-delivery-photo",
    ),
    path(
        "admin/orders/<int:id>/delivery-photo",
        delivery_views.AdminDeliveryPhotoView.as_view(),
        name="admin-delivery-photo",
    ),
    path(
        "admin/orders/<int:id>/mark-delivered",
        delivery_views.AdminMarkDeliveredView.as_view(),
        name="admin-mark-delivered",
    ),
    path(
        "admin/orders/<int:id>/pickup-photo",
        delivery_views.AdminPickupPhotoView.as_view(),
        name="admin-pickup-photo",
    ),
    path(
        "merchant/orders/<int:id>/pickup-photo",
        delivery_views.MerchantPickupPhotoView.as_view(),
        name="merchant-pickup-photo",
    ),
    path(
        "rider/orders/<int:id>/collect",
        delivery_views.CollectView.as_view(),
        name="rider-collect",
    ),
    path(
        "rider/orders/<int:id>/delivered",
        delivery_views.DeliveredView.as_view(),
        name="rider-delivered",
    ),
    path(
        "rider/orders/<int:id>/fail",
        delivery_views.FailView.as_view(),
        name="rider-fail",
    ),
    path(
        "merchant/orders/<int:id>/return-received",
        delivery_views.ReturnReceivedView.as_view(),
        name="merchant-order-return",
    ),
    path(
        "merchant/orders/<int:id>/received",
        delivery_views.ReceivedView.as_view(),
        name="merchant-order-received",
    ),
    path(
        "merchant/orders/<int:id>/cash-issue",
        delivery_views.CashIssueView.as_view(),
        name="merchant-order-cash-issue",
    ),
    path(
        "admin/dispatch", task_views.AdminDispatchView.as_view(), name="admin-dispatch"
    ),
    path(
        "admin/orders/<int:id>/assign",
        task_views.AdminAssignView.as_view(),
        name="admin-order-assign",
    ),
    path("admin/riders", views.AdminRiderListView.as_view(), name="admin-riders"),
    path(
        "admin/riders/<int:id>",
        rider_page.RiderDetailView.as_view(),
        name="admin-rider",
    ),
    path(
        "admin/riders/<int:id>/overview",
        rider_page.RiderOverviewView.as_view(),
        name="admin-rider-overview",
    ),
    path(
        "admin/riders/<int:id>/deliveries",
        rider_page.RiderDeliveriesView.as_view(),
        name="admin-rider-deliveries",
    ),
    path(
        "admin/riders/<int:id>/photos/<str:kind>",
        views.AdminRiderPhotoView.as_view(),
        name="admin-rider-photo",
    ),
    path(
        "admin/riders/<int:id>/approve",
        views.AdminApproveRiderView.as_view(),
        name="admin-rider-approve",
    ),
    path(
        "admin/riders/<int:id>/status",
        views.AdminRiderStatusView.as_view(),
        name="admin-rider-status",
    ),
    path(
        "admin/riders/<int:id>/settle",
        views.AdminRiderSettleView.as_view(),
        name="admin-rider-settle",
    ),
]

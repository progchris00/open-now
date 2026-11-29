from django.urls import path

from . import task_views, views

urlpatterns = [
    path("rider/signup", views.SignUpView.as_view(), name="rider-signup"),
    path("rider/me", views.MeView.as_view(), name="rider-me"),
    path("rider/photos/<str:kind>", views.PhotoView.as_view(), name="rider-photo"),
    path(
        "rider/orientation", views.OrientationView.as_view(), name="rider-orientation"
    ),
    path("rider/online", views.OnlineView.as_view(), name="rider-online"),
    path("rider/offline", views.OfflineView.as_view(), name="rider-offline"),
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
]

from django.urls import path

from . import views

urlpatterns = [
    path("rider/signup", views.SignUpView.as_view(), name="rider-signup"),
    path("rider/me", views.MeView.as_view(), name="rider-me"),
    path("rider/photos/<str:kind>", views.PhotoView.as_view(), name="rider-photo"),
    path(
        "rider/orientation", views.OrientationView.as_view(), name="rider-orientation"
    ),
    path("rider/online", views.OnlineView.as_view(), name="rider-online"),
    path("rider/offline", views.OfflineView.as_view(), name="rider-offline"),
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

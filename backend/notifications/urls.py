from django.urls import path

from .views import (
    NotificationListView,
    NotificationView,
    ReadAllView,
    ReadView,
    UnreadCountView,
    UnreadView,
)

urlpatterns = [
    path("notifications", NotificationListView.as_view(), name="notifications"),
    path(
        "notifications/unread-count",
        UnreadCountView.as_view(),
        name="notifications-unread",
    ),
    path(
        "notifications/read-all", ReadAllView.as_view(), name="notifications-read-all"
    ),
    path("notifications/<int:id>/read", ReadView.as_view(), name="notification-read"),
    path(
        "notifications/<int:id>/unread",
        UnreadView.as_view(),
        name="notification-unread",
    ),
    path("notifications/<int:id>", NotificationView.as_view(), name="notification"),
]

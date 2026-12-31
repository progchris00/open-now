from django.urls import path

from . import views

urlpatterns = [
    # UI77: the rider's inbox.
    path("rider/chats", views.RiderChatsView.as_view(), name="rider-chats"),
    # UI44-2: the rider and the customer about one order.
    path(
        "rider/orders/<int:id>/chat",
        views.RiderSideChatView.as_view(),
        name="rider-chat",
    ),
    path(
        "rider/orders/<int:id>/chat/read",
        views.RiderSideReadView.as_view(),
        name="rider-chat-read",
    ),
    path(
        "orders/<int:id>/rider-chat",
        views.CustomerSideChatView.as_view(),
        name="customer-rider-chat",
    ),
    path(
        "orders/<int:id>/rider-chat/read",
        views.CustomerSideReadView.as_view(),
        name="customer-rider-chat-read",
    ),
    path("chat/conversations", views.StartView.as_view(), name="chats"),
    path(
        "chat/conversations/<int:id>/messages",
        views.MessagesView.as_view(),
        name="chat-messages",
    ),
    path(
        "chat/conversations/<int:id>/read", views.ReadView.as_view(), name="chat-read"
    ),
    path(
        "chat/conversations/<int:id>/report",
        views.ReportView.as_view(),
        name="chat-report",
    ),
    path("merchant/chat", views.InboxView.as_view(), name="merchant-chat"),
    path("merchant/chat/<int:id>/block", views.BlockView.as_view(), name="chat-block"),
    path(
        "admin/chat/<int:id>/messages",
        views.AdminMessagesView.as_view(),
        name="admin-chat",
    ),
]

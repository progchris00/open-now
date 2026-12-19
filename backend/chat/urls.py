from django.urls import path

from . import views

urlpatterns = [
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

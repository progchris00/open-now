from django.urls import path

from . import views

urlpatterns = [
    path(
        "admin/inbox/threads",
        views.AdminThreadListView.as_view(),
        name="admin-inbox-threads",
    ),
    path(
        "admin/inbox/threads/for",
        views.AdminThreadForView.as_view(),
        name="admin-inbox-thread-for",
    ),
    path(
        "admin/inbox/threads/<int:id>/messages",
        views.AdminMessagesView.as_view(),
        name="admin-inbox-messages",
    ),
    path(
        "admin/inbox/unread", views.AdminUnreadView.as_view(), name="admin-inbox-unread"
    ),
    path("support-chat", views.OwnThreadView.as_view(), name="support-chat"),
    path(
        "support-chat/typing", views.OwnTypingView.as_view(), name="support-chat-typing"
    ),
    path(
        "admin/inbox/threads/<int:id>/typing",
        views.AdminTypingView.as_view(),
        name="admin-inbox-typing",
    ),
    path(
        "support-photos/<int:id>",
        views.SupportPhotoView.as_view(),
        name="support-photo",
    ),
    path(
        "support-chat/unread", views.OwnUnreadView.as_view(), name="support-chat-unread"
    ),
]

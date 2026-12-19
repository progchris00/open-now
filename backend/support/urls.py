from django.urls import path

from . import views

urlpatterns = [
    path("complaints", views.ComplaintView.as_view(), name="complaints"),
    path(
        "complaints/not-mine", views.NotMineView.as_view(), name="complaints-not-mine"
    ),
    path("inquiries", views.InquiryView.as_view(), name="inquiries"),
    path(
        "merchant/inquiries",
        views.MerchantInquiriesView.as_view(),
        name="merchant-inquiries",
    ),
    path(
        "admin/complaints/summary",
        views.AdminComplaintSummaryView.as_view(),
        name="admin-complaints-summary",
    ),
    path(
        "admin/complaints", views.AdminComplaintsView.as_view(), name="admin-complaints"
    ),
    path(
        "admin/complaints/<int:id>/resolve",
        views.AdminResolveView.as_view(),
        name="admin-complaint-resolve",
    ),
    path("admin/blocks", views.AdminBlocksView.as_view(), name="admin-blocks"),
    path(
        "admin/blocks/<int:id>/unblock",
        views.AdminUnblockView.as_view(),
        name="admin-unblock",
    ),
]

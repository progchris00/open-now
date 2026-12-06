from django.urls import path

from . import area_views, views

urlpatterns = [
    path("admin/dashboard", views.DashboardView.as_view(), name="admin-dashboard"),
    path("admin/orders", views.OrderSearchView.as_view(), name="admin-orders"),
    path(
        "admin/orders/<int:id>", views.OrderTimelineView.as_view(), name="admin-order"
    ),
    path("admin/shops-today", views.ShopsTodayView.as_view(), name="admin-shops-today"),
    path("admin/areas", area_views.AdminAreaListView.as_view(), name="admin-areas"),
    path(
        "admin/areas/<int:id>",
        area_views.AdminAreaDetailView.as_view(),
        name="admin-area",
    ),
    path(
        "admin/areas/<int:id>/preview",
        area_views.AdminAreaPreviewView.as_view(),
        name="admin-area-preview",
    ),
    path(
        "admin/areas/<int:id>/pause",
        views.AreaPauseView.as_view(),
        name="admin-area-pause",
    ),
    path("admin/cash-cases", views.CashCasesView.as_view(), name="admin-cash-cases"),
    path(
        "admin/cash-cases/<int:id>",
        views.CashCaseDecisionView.as_view(),
        name="admin-cash-case",
    ),
    path("admin/reports", views.ReportView.as_view(), name="admin-reports"),
]

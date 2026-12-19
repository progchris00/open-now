from django.urls import path

from . import (
    admin_ui_views,
    area_views,
    figures,
    glance,
    live_views,
    money_views,
    order_browse,
    order_export,
    preferences,
    region_views,
    saved_views,
    search,
    shop_page,
    stats,
    views,
    waits,
)

urlpatterns = [
    path("admin/dashboard", views.DashboardView.as_view(), name="admin-dashboard"),
    path("admin/orders", views.OrderSearchView.as_view(), name="admin-orders"),
    path(
        "admin/orders/browse",
        order_browse.OrderBrowseView.as_view(),
        name="admin-orders-browse",
    ),
    path(
        "admin/orders/export",
        order_export.OrderExportView.as_view(),
        name="admin-orders-export",
    ),
    path(
        "admin/orders/<int:id>", views.OrderTimelineView.as_view(), name="admin-order"
    ),
    path("admin/shops-today", views.ShopsTodayView.as_view(), name="admin-shops-today"),
    path("admin/shops/poke", views.ShopPokeManyView.as_view(), name="admin-shops-poke"),
    path(
        "admin/shops/<int:id>/poke",
        views.ShopPokeView.as_view(),
        name="admin-shop-poke",
    ),
    path("admin/areas", area_views.AdminAreaListView.as_view(), name="admin-areas"),
    # UI21-1: areas by region.
    path(
        "admin/area-regions",
        region_views.AreaRegionsView.as_view(),
        name="admin-area-regions",
    ),
    path(
        "admin/area-regions/<str:code>",
        region_views.AreaRegionView.as_view(),
        name="admin-area-region",
    ),
    path(
        "admin/areas/stats", area_views.AreaStatsView.as_view(), name="admin-area-stats"
    ),
    path("admin/areas/pins", area_views.AreaPinsView.as_view(), name="admin-area-pins"),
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
    path("admin/counts", admin_ui_views.AdminCountsView.as_view(), name="admin-counts"),
    path(
        "admin/reviews/summary",
        admin_ui_views.AdminReviewSummaryView.as_view(),
        name="admin-reviews-summary",
    ),
    path(
        "admin/reviews", admin_ui_views.AdminReviewsView.as_view(), name="admin-reviews"
    ),
    path(
        "admin/money/payments",
        money_views.MoneyPaymentsView.as_view(),
        name="admin-money-payments",
    ),
    path(
        "admin/money/returns",
        money_views.MoneyReturnsView.as_view(),
        name="admin-money-returns",
    ),
    path(
        "admin/orders/summary",
        money_views.OrdersSummaryView.as_view(),
        name="admin-orders-summary",
    ),
    path(
        "admin/money/summary",
        money_views.MoneySummaryView.as_view(),
        name="admin-money-summary",
    ),
    path(
        "admin/money/totals",
        money_views.MoneyTotalsView.as_view(),
        name="admin-money-totals",
    ),
    path(
        "admin/cash-cases/<int:id>",
        views.CashCaseDecisionView.as_view(),
        name="admin-cash-case",
    ),
    path("admin/reports", views.ReportView.as_view(), name="admin-reports"),
    path(
        "admin/reports/charts/<str:section>",
        views.ReportChartsView.as_view(),
        name="admin-report-charts",
    ),
    path(
        "admin/reports/daily",
        live_views.DailyReportView.as_view(),
        name="admin-reports-daily",
    ),
    path(
        "admin/reports/daily.csv",
        live_views.DailyReportCsvView.as_view(),
        name="admin-reports-daily-csv",
    ),
    path("admin/live-map", live_views.LiveMapView.as_view(), name="admin-live-map"),
    path("admin/stats", stats.StatsView.as_view(), name="admin-stats"),
    path("admin/glance", glance.GlanceView.as_view(), name="admin-glance"),
    path("admin/area-waits", waits.AreaWaitsView.as_view(), name="admin-area-waits"),
    path(
        "admin/preferences/dashboard",
        preferences.DashboardPreferenceView.as_view(),
        name="admin-dashboard-preference",
    ),
    path(
        "admin/preferences/search",
        preferences.SearchPreferenceView.as_view(),
        name="admin-search-preference",
    ),
    path(
        "admin/preferences/orders-table",
        preferences.OrdersTablePreferenceView.as_view(),
        name="admin-orders-table-preference",
    ),
    path(
        "admin/preferences/tables",
        preferences.TablesPreferenceView.as_view(),
        name="admin-tables-preference",
    ),
    path(
        "admin/preferences/orders-filters",
        preferences.OrdersFiltersPreferenceView.as_view(),
        name="admin-orders-filters-preference",
    ),
    path(
        "admin/preferences/shops-today",
        preferences.ShopsTodayPreferenceView.as_view(),
        name="admin-shops-today-preference",
    ),
    path(
        "admin/preferences/shop-page",
        preferences.ShopPagePreferenceView.as_view(),
        name="admin-shop-page-preference",
    ),
    path(
        "admin/preferences/saved-views/<str:page>",
        saved_views.SavedViewsView.as_view(),
        name="admin-saved-views",
    ),
    path(
        "admin/preferences/page-views",
        preferences.PageViewsView.as_view(),
        name="admin-page-views",
    ),
    path(
        "admin/preferences/page-views/<str:page>",
        preferences.PageViewView.as_view(),
        name="admin-page-view",
    ),
    path(
        "admin/preferences/rider-page",
        preferences.RiderPagePreferenceView.as_view(),
        name="admin-rider-page-preference",
    ),
    path(
        "admin/shops/<int:id>/overview",
        shop_page.ShopOverviewView.as_view(),
        name="admin-shop-overview",
    ),
    path(
        "admin/shops/<int:id>/products",
        shop_page.ShopProductsView.as_view(),
        name="admin-shop-products",
    ),
    path(
        "admin/shops/<int:id>/checkins",
        shop_page.ShopCheckInsView.as_view(),
        name="admin-shop-checkins",
    ),
    path("admin/search", search.AdminSearchView.as_view(), name="admin-search"),
    path("admin/figures", figures.FigureListView.as_view(), name="admin-figures"),
    path(
        "admin/figures/values",
        figures.FigureValuesView.as_view(),
        name="admin-figure-values",
    ),
    path(
        "admin/figures/preview",
        figures.FigurePreviewView.as_view(),
        name="admin-figure-preview",
    ),
    path(
        "admin/figures/<int:id>",
        figures.FigureDetailView.as_view(),
        name="admin-figure",
    ),
]

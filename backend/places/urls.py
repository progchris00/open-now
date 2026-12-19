from django.urls import path

from . import fix_views, views

urlpatterns = [
    path(
        "admin/places/unmatched",
        fix_views.UnmatchedView.as_view(),
        name="admin-places-unmatched",
    ),
    path("admin/places/fix", fix_views.FixView.as_view(), name="admin-places-fix"),
    path("places/provinces", views.ProvinceListView.as_view(), name="places-provinces"),
    path("places/cities", views.CityListView.as_view(), name="places-cities"),
    path("places/barangays", views.BarangayListView.as_view(), name="places-barangays"),
    path(
        "places/barangays/<str:code>",
        views.BarangayDetailView.as_view(),
        name="places-barangay",
    ),
    path("places/search", views.PlaceSearchView.as_view(), name="places-search"),
]

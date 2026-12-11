from django.urls import path

from . import views

urlpatterns = [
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

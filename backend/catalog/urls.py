from django.urls import path

from .views import AreaListView, CategoryListView, ShopListView

urlpatterns = [
    path("areas", AreaListView.as_view(), name="areas"),
    path("categories", CategoryListView.as_view(), name="categories"),
    path("shops", ShopListView.as_view(), name="shops"),
]

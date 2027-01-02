from django.urls import path

from . import views

urlpatterns = [
    path("merchant/balik-suki", views.ProgramView.as_view(), name="suki-program"),
    path(
        "merchant/balik-suki/rewards", views.RewardsView.as_view(), name="suki-rewards"
    ),
    path(
        "merchant/balik-suki/rewards/<int:id>",
        views.RewardView.as_view(),
        name="suki-reward",
    ),
    path("merchant/balik-suki/stats", views.StatsView.as_view(), name="suki-stats"),
    path("shops/<int:id>/suki", views.ShopSukiView.as_view(), name="shop-suki"),
    path("me/points", views.MyPointsView.as_view(), name="my-points"),
]

from django.urls import path

from .views import admin_setting, admin_setting_groups, admin_settings

urlpatterns = [
    path("admin/settings", admin_settings, name="admin-settings"),
    path(
        "admin/settings/groups",
        admin_setting_groups,
        name="admin-setting-groups",
    ),
    path("admin/settings/<str:key>", admin_setting, name="admin-setting"),
]

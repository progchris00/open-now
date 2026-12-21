from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView

urlpatterns = [
    # Django's own admin, for the team only: Caddy does not serve it, and
    # it stays off /admin, which is the app's admin pages (issue #8).
    path("django-admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/", include("core.urls")),
    path("api/", include("places.urls")),
    path("api/", include("inbox.urls")),
    path("api/", include("settings_store.urls")),
    path("api/", include("audit.urls")),
    path("api/", include("cash.urls")),
    path("api/", include("orders.urls")),
    path("api/", include("accounts.urls")),
    path("api/", include("shops.urls")),
    path("api/", include("riders.urls")),
    path("api/", include("billing.urls")),
    path("api/", include("notifications.urls")),
    path("api/", include("reviews.urls")),
    path("api/", include("chat.urls")),
    path("api/", include("loyalty.urls")),
    path("api/", include("ops.urls")),
    path("api/", include("support.urls")),
    path("api/", include("catalog.urls")),
]

# Public product and shop photos (M3). In production Caddy serves /media/*.
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

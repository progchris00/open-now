from django.urls import path

from .csp_views import csp_report
from .event_views import events
from .views import health

urlpatterns = [
    path("health", health, name="health"),
    # UI30-3: Content-Security-Policy reports (public, capped, throttled).
    path("csp-report", csp_report, name="csp-report"),
    # UI18-4: served by the events service (uvicorn); see compose.yaml.
    path("events", events, name="events"),
]

from django.urls import path

from .event_views import events
from .views import health

urlpatterns = [
    path("health", health, name="health"),
    # UI18-4: served by the events service (uvicorn); see compose.yaml.
    path("events", events, name="events"),
]

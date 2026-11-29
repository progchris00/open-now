"""Project-wide settings from the setup issues #2, #3, #5 and #6."""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = BACKEND_ROOT.parent


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

    import django

    django.setup()


def test_api_requires_sign_in_by_default() -> None:
    """#5: a new endpoint without permission_classes is not open to everyone."""
    configure_django()
    from django.conf import settings

    assert settings.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] == [
        "rest_framework.permissions.IsAuthenticated"
    ]


def test_new_endpoint_without_permission_refuses_anonymous() -> None:
    """#5: the default actually applies to a view that sets nothing."""
    configure_django()
    from rest_framework.response import Response
    from rest_framework.test import APIRequestFactory
    from rest_framework.views import APIView

    class Unprotected(APIView):
        def get(self, request):
            return Response({"ok": True})

    request = APIRequestFactory().get("/api/example")
    response = Unprotected.as_view()(request)

    assert response.status_code == 403


def test_schema_stays_public() -> None:
    """#5: the contract endpoint is still readable without signing in."""
    configure_django()
    from django.test import Client

    response = Client().get("/api/schema/?format=json")

    assert response.status_code == 200


def test_celery_uses_manila_time() -> None:
    """#6: beat schedules run on Manila time, not UTC."""
    configure_django()
    from config.celery import app

    assert app.conf.timezone == "Asia/Manila"
    assert app.conf.enable_utc is True


def test_geodjango_app_is_installed() -> None:
    """#3: GeoDjango is fully enabled, not only the PostGIS engine."""
    configure_django()
    from django.conf import settings

    assert settings.DATABASES["default"]["ENGINE"] == (
        "django.contrib.gis.db.backends.postgis"
    )
    assert "django.contrib.gis" in settings.INSTALLED_APPS


def test_web_public_folder_is_in_the_repository() -> None:
    """#2: a fresh clone can build the web image without a CI workaround."""
    assert (REPOSITORY_ROOT / "web" / "public").is_dir()
    assert (
        "mkdir -p web/public"
        not in (REPOSITORY_ROOT / ".github" / "workflows" / "ci.yml").read_text()
    )

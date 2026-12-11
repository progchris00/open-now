"""The invisible Turnstile bot check (S2-02.1).

Sign-in codes, placing an order and service inquiries carry the widget's
token in the X-Turnstile-Token header. With TURNSTILE_SECRET_KEY set, the
server asks Cloudflare's siteverify: a missing or bad token is refused with
400 bot_check. Without a key (development, tests) the check is skipped, the
stand-in for the real keys. If Cloudflare can't be reached the request goes
through and a warning is logged, so an outage never stops orders.
"""

from __future__ import annotations

import io
import json
import os
import sys
from pathlib import Path
from unittest.mock import patch

BACKEND_ROOT = Path(__file__).resolve().parents[2]
SECRET = "1x0000000000000000000000000000000AA"


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.test_settings")

    import django

    django.setup()


def guarded_view(**options):
    configure_django()
    from rest_framework.permissions import AllowAny
    from rest_framework.response import Response
    from rest_framework.views import APIView

    from core.turnstile import requires_turnstile

    class View(APIView):
        permission_classes = [AllowAny]
        authentication_classes: list = []

        @requires_turnstile(**options)
        def post(self, request):
            return Response({"ok": True})

    return View.as_view()


def post(view, token=None):
    from rest_framework.test import APIRequestFactory

    headers = {"HTTP_X_TURNSTILE_TOKEN": token} if token else {}
    request = APIRequestFactory().post(
        "/x", {}, format="json", REMOTE_ADDR="203.0.113.9", **headers
    )
    return view(request)


def cloudflare(success: bool):
    body = json.dumps(
        {
            "success": success,
            "error-codes": [] if success else ["invalid-input-response"],
        }
    )
    return io.BytesIO(body.encode())


def test_valid_token_passes() -> None:
    view = guarded_view()
    from django.test import override_settings

    with (
        override_settings(TURNSTILE_SECRET_KEY=SECRET),
        patch("core.turnstile.urlopen", return_value=cloudflare(True)) as call,
    ):
        response = post(view, "good-token")

    assert response.status_code == 200
    sent = call.call_args.args[0].data.decode()
    assert "secret=1x0000000000000000000000000000000AA" in sent
    assert "response=good-token" in sent
    assert "remoteip=203.0.113.9" in sent


def test_missing_token_rejected() -> None:
    view = guarded_view()
    from django.test import override_settings

    with (
        override_settings(TURNSTILE_SECRET_KEY=SECRET),
        patch("core.turnstile.urlopen") as call,
    ):
        response = post(view)

    assert response.status_code == 400
    assert response.data["code"] == "bot_check"
    call.assert_not_called()


def test_bad_token_rejected() -> None:
    view = guarded_view()
    from django.test import override_settings

    with (
        override_settings(TURNSTILE_SECRET_KEY=SECRET),
        patch("core.turnstile.urlopen", return_value=cloudflare(False)),
    ):
        assert post(view, "bad").status_code == 400


def test_no_key_skips_the_check() -> None:
    view = guarded_view()
    from django.test import override_settings

    with (
        override_settings(TURNSTILE_SECRET_KEY=""),
        patch("core.turnstile.urlopen") as call,
    ):
        assert post(view).status_code == 200
    call.assert_not_called()


def test_an_unreachable_cloudflare_lets_the_request_through(caplog) -> None:
    from urllib.error import URLError

    view = guarded_view()
    from django.test import override_settings

    with (
        override_settings(TURNSTILE_SECRET_KEY=SECRET),
        patch("core.turnstile.urlopen", side_effect=URLError("down")),
    ):
        assert post(view, "token").status_code == 200
    assert "Turnstile" in caplog.text


def test_skip_lets_a_replay_through() -> None:
    view = guarded_view(skip=lambda request: True)
    from django.test import override_settings

    with override_settings(TURNSTILE_SECRET_KEY=SECRET):
        assert post(view).status_code == 200


def test_the_forms_document_the_header() -> None:
    import yaml

    schema = yaml.safe_load((BACKEND_ROOT / "openapi.yaml").read_text(encoding="utf8"))
    for path in ("/api/auth/code", "/api/orders", "/api/inquiries"):
        parameters = schema["paths"][path]["post"].get("parameters", [])
        assert "X-Turnstile-Token" in [p["name"] for p in parameters], path

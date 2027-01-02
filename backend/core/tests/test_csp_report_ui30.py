"""UI30-3: browsers send Content-Security-Policy reports here."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY = BACKEND_ROOT.parent


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    import django

    django.setup()


@pytest.fixture
def client():
    configure_django()
    from django.core.cache import cache
    from django.test import Client

    cache.clear()
    return Client()


REPORT = {
    "csp-report": {
        "document-uri": "https://openow.test/admin?code=123456",
        "violated-directive": "img-src",
        "effective-directive": "img-src",
        "blocked-uri": "https://evil.example/x.png?token=abc",
    }
}


def post(client, body, content_type="application/csp-report", **extra):
    return client.post("/api/csp-report", data=body, content_type=content_type, **extra)


def test_a_report_is_logged_without_query_strings(client, caplog) -> None:
    caplog.set_level("WARNING", logger="openow.csp")
    response = post(client, json.dumps(REPORT))
    assert response.status_code == 204
    line = " ".join(r.getMessage() for r in caplog.records)
    assert "img-src" in line
    assert "evil.example" in line
    assert "/admin" in line
    assert "123456" not in line and "token" not in line


def test_the_newer_report_format_works_too(client) -> None:
    body = [
        {
            "type": "csp-violation",
            "body": {
                "documentURL": "https://a.test/",
                "effectiveDirective": "script-src",
                "blockedURL": "inline",
            },
        }
    ]
    assert post(client, json.dumps(body), "application/reports+json").status_code == 204


def test_too_big_is_refused(client) -> None:
    assert post(client, "x" * 9000).status_code == 413


def test_bad_json_is_refused(client) -> None:
    assert post(client, "not json").status_code == 400


def test_only_post(client) -> None:
    assert client.get("/api/csp-report").status_code == 405


def test_floods_are_throttled(client) -> None:
    codes = [post(client, json.dumps(REPORT)).status_code for _ in range(31)]
    assert codes[:30] == [204] * 30
    assert codes[30] == 429


def test_caddy_sends_a_report_only_policy() -> None:
    caddy = (REPOSITORY / "docker" / "Caddyfile").read_text(encoding="utf-8")
    assert "Content-Security-Policy-Report-Only" in caddy
    assert "report-uri /api/csp-report" in caddy
    assert "frame-ancestors 'none'" in caddy
    assert "object-src 'none'" in caddy

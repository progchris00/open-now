"""Production never falls back to development defaults (GitHub issue #8).

With DJANGO_ENV=production (set by compose.prod.yaml) the settings refuse
to load without DJANGO_SECRET_KEY or with DJANGO_DEBUG on. Admin passwords
follow Django's password rules. Django's own admin lives at
/django-admin/, which Caddy does not serve, so it never meets the app's
/admin pages. The production compose file publishes no database port; the
development one publishes it on 127.0.0.1 only.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import yaml

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = BACKEND_ROOT.parent


def load_settings(**env: str) -> subprocess.CompletedProcess:
    clean = {
        key: value
        for key, value in os.environ.items()
        if key not in {"DJANGO_SECRET_KEY", "DJANGO_DEBUG", "DJANGO_ENV"}
    }
    return subprocess.run(
        [sys.executable, "-c", "import config.settings as s; print(s.DEBUG)"],
        cwd=BACKEND_ROOT,
        env={**clean, **env},
        capture_output=True,
        text=True,
        check=False,
    )


def test_production_needs_a_secret_key() -> None:
    result = load_settings(DJANGO_ENV="production")

    assert result.returncode != 0
    assert "DJANGO_SECRET_KEY" in result.stderr


def test_production_refuses_debug() -> None:
    result = load_settings(
        DJANGO_ENV="production", DJANGO_SECRET_KEY="x" * 50, DJANGO_DEBUG="true"
    )

    assert result.returncode != 0
    assert "DJANGO_DEBUG" in result.stderr


def test_production_with_a_key_loads() -> None:
    result = load_settings(DJANGO_ENV="production", DJANGO_SECRET_KEY="x" * 50)

    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "False"


def test_development_still_works_without_a_key() -> None:
    assert load_settings().returncode == 0


def test_admin_passwords_follow_the_password_rules() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    from config import settings

    names = [
        rule["NAME"].rsplit(".", 1)[-1] for rule in settings.AUTH_PASSWORD_VALIDATORS
    ]
    assert names == [
        "UserAttributeSimilarityValidator",
        "MinimumLengthValidator",
        "CommonPasswordValidator",
        "NumericPasswordValidator",
    ]


def test_django_admin_is_off_the_app_admin_path() -> None:
    source = (BACKEND_ROOT / "config" / "urls.py").read_text(encoding="utf8")

    assert 'path("django-admin/", admin.site.urls)' in source
    assert 'path("admin/", admin.site.urls)' not in source


class Loader(yaml.SafeLoader):
    """Reads compose files, keeping !reset values as plain values."""


Loader.add_constructor("!reset", lambda loader, node: loader.construct_sequence(node))


def compose(name: str) -> dict:
    return yaml.load((REPOSITORY_ROOT / name).read_text(encoding="utf8"), Loader=Loader)


def test_production_publishes_no_database_port() -> None:
    production = compose("compose.prod.yaml")

    assert production["services"]["db"]["ports"] == []
    environment = production["x-backend-production"]["environment"]
    assert environment["DJANGO_ENV"] == "production"
    assert environment["DJANGO_DEBUG"] == "false"


def test_development_database_port_is_local_only() -> None:
    ports = compose("compose.yaml")["services"]["db"]["ports"]

    assert all(str(port).startswith("127.0.0.1:") for port in ports)

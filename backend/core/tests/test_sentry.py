"""Error reports go to Sentry with the release tag (S3-01.1).

core.observability.init_sentry starts the Sentry SDK when SENTRY_DSN is
set: Django, Celery and logging errors are reported with the release
(SENTRY_RELEASE, e.g. v1.2.0 or the commit) and the environment. Personal
data (phone numbers, cookies) is never sent. Without a DSN nothing starts.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND_ROOT))

DSN = "https://public@o0.ingest.sentry.io/0"


@pytest.fixture(autouse=True)
def sentry_off_afterwards():
    """Started here only: switch Sentry off so no other test reports."""
    yield
    import sentry_sdk

    sentry_sdk.get_client().close(timeout=0)
    sentry_sdk.init(dsn=None)


def test_sentry_configured_with_release() -> None:
    import sentry_sdk

    from core.observability import init_sentry

    started = init_sentry(
        {"SENTRY_DSN": DSN, "SENTRY_RELEASE": "v1.2.0", "SENTRY_ENVIRONMENT": "staging"}
    )

    options = sentry_sdk.get_client().options
    assert started is True
    assert options["release"] == "v1.2.0"
    assert options["environment"] == "staging"
    assert options["send_default_pii"] is False
    integrations = {
        type(i).__name__ for i in sentry_sdk.get_client().integrations.values()
    }
    assert {"DjangoIntegration", "CeleryIntegration"} <= integrations


def test_no_dsn_starts_nothing() -> None:
    from core.observability import init_sentry

    assert init_sentry({}) is False

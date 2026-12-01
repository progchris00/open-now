"""Error reports to Sentry (S3-01.1).

init_sentry() starts the Sentry SDK when SENTRY_DSN is set (Sentry
Developer, the free plan): unhandled errors in Django views, Celery tasks
and error logs are reported, tagged with SENTRY_RELEASE (the deploy job
sets it to the tag or commit) and SENTRY_ENVIRONMENT. Personal data is
never sent: no cookies, headers with identities, or request bodies with
phone numbers. Without a DSN (development, tests) nothing starts.
"""

from __future__ import annotations

from collections.abc import Mapping


def init_sentry(env: Mapping[str, str]) -> bool:
    dsn = env.get("SENTRY_DSN", "")
    if not dsn:
        return False

    import sentry_sdk
    from sentry_sdk.integrations.celery import CeleryIntegration
    from sentry_sdk.integrations.django import DjangoIntegration

    sentry_sdk.init(
        dsn=dsn,
        release=env.get("SENTRY_RELEASE") or None,
        environment=env.get("SENTRY_ENVIRONMENT", "production"),
        integrations=[DjangoIntegration(), CeleryIntegration()],
        send_default_pii=False,
        max_request_body_size="never",
        traces_sample_rate=float(env.get("SENTRY_TRACES_SAMPLE_RATE", "0")),
    )
    return True

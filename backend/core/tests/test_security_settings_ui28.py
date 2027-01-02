"""UI28-2: production forces secure cookies, HTTPS and safe headers."""

from core.security_settings import security_settings


def test_production_turns_on_https_only_settings():
    s = security_settings("production")
    assert s["SESSION_COOKIE_SECURE"] is True
    assert s["CSRF_COOKIE_SECURE"] is True
    assert s["SECURE_PROXY_SSL_HEADER"] == ("HTTP_X_FORWARDED_PROTO", "https")
    assert s["SECURE_HSTS_SECONDS"] == 31536000
    assert s["SECURE_HSTS_PRELOAD"] is False


def test_development_keeps_plain_http_working():
    s = security_settings("development")
    assert s["SESSION_COOKIE_SECURE"] is False
    assert s["CSRF_COOKIE_SECURE"] is False
    assert s["SECURE_HSTS_SECONDS"] == 0


def test_safe_headers_everywhere():
    for env in ("development", "production"):
        s = security_settings(env)
        assert s["SECURE_CONTENT_TYPE_NOSNIFF"] is True
        assert s["X_FRAME_OPTIONS"] == "DENY"
        assert s["SECURE_REFERRER_POLICY"] == "strict-origin-when-cross-origin"

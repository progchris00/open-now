"""UI28-2: security settings by environment.

Production sits behind Caddy, which terminates HTTPS and sets
X-Forwarded-Proto. Development runs on plain http, so the HTTPS-only
flags stay off there.
"""


def security_settings(env: str) -> dict:
    prod = env == "production"
    return {
        "SESSION_COOKIE_SECURE": prod,
        "CSRF_COOKIE_SECURE": prod,
        "SECURE_PROXY_SSL_HEADER": ("HTTP_X_FORWARDED_PROTO", "https")
        if prod
        else None,
        # One year, no preload: preload is hard to undo.
        "SECURE_HSTS_SECONDS": 31536000 if prod else 0,
        "SECURE_HSTS_INCLUDE_SUBDOMAINS": False,
        "SECURE_HSTS_PRELOAD": False,
        "SECURE_CONTENT_TYPE_NOSNIFF": True,
        "X_FRAME_OPTIONS": "DENY",
        "SECURE_REFERRER_POLICY": "strict-origin-when-cross-origin",
    }

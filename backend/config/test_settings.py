from .settings import *  # noqa: F403

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
}

# Tests sign admins in with force_authenticate; test_admin_mfa turns this on.
ADMIN_MFA_REQUIRED = False

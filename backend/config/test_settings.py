from .settings import *  # noqa: F403

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
}

# Tests sign admins in with force_authenticate; test_admin_mfa turns this on.
ADMIN_MFA_REQUIRED = False

# Tests get their own database (GitHub issue #4), created when missing.
DATABASES = {
    "default": {
        **DATABASES["default"],  # noqa: F405
        "NAME": os.getenv(  # noqa: F405
            "POSTGRES_TEST_DB",
            f"{DATABASES['default']['NAME']}_test",  # noqa: F405
        ),
    }
}

from core.testdb import ensure_database  # noqa: E402

ensure_database(DATABASES["default"])

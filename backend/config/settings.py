from __future__ import annotations

import os
from pathlib import Path

from celery.schedules import crontab
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "development-only-secret-key")
DEBUG = os.getenv("DJANGO_DEBUG", "false").lower() == "true"
# C4: the public address in texts (order tracking links).
SITE_URL = os.getenv("SITE_URL", "http://localhost:8080").rstrip("/")

# Production (compose.prod.yaml) never falls back to development defaults
# (GitHub issue #8).
DJANGO_ENV = os.getenv("DJANGO_ENV", "development")
if DJANGO_ENV == "production":
    if not os.getenv("DJANGO_SECRET_KEY"):
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")
    if DEBUG:
        raise ImproperlyConfigured("DJANGO_DEBUG must be off in production.")
ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv(
        "DJANGO_ALLOWED_HOSTS",
        "localhost,127.0.0.1,testserver,api",
    ).split(",")
    if host.strip()
]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.gis",
    "django.contrib.postgres",
    "rest_framework",
    "drf_spectacular",
    "core.apps.CoreConfig",
    "settings_store.apps.SettingsStoreConfig",
    "pricing.apps.PricingConfig",
    "audit.apps.AuditConfig",
    "orders.apps.OrdersConfig",
    "sms.apps.SmsConfig",
    "cash.apps.CashConfig",
    "accounts.apps.AccountsConfig",
    "places.apps.PlacesConfig",
    "inbox.apps.InboxConfig",
    "catalog.apps.CatalogConfig",
    "shops.apps.ShopsConfig",
    "riders.apps.RidersConfig",
    "billing.apps.BillingConfig",
    "ops.apps.OpsConfig",
    "support.apps.SupportConfig",
    "notifications.apps.NotificationsConfig",
    "reviews.apps.ReviewsConfig",
    "chat.apps.ChatConfig",
    "loyalty.apps.LoyaltyConfig",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "accounts.admin_sessions.TouchAdminSessionMiddleware",
    "accounts.admin_idle.AdminIdleMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.contrib.gis.db.backends.postgis",
        "NAME": os.getenv("POSTGRES_DB", "opennow"),
        "USER": os.getenv("POSTGRES_USER", "opennow"),
        "PASSWORD": os.getenv("POSTGRES_PASSWORD", "opennow"),
        "HOST": os.getenv("POSTGRES_HOST", "127.0.0.1"),
        "PORT": os.getenv("POSTGRES_PORT", "5432"),
        # Keep connections between requests (S4-14.1 load test), checked
        # before reuse so a restarted database is no problem.
        "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
        "CONN_HEALTH_CHECKS": True,
    }
}

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": os.environ.get(
            "REDIS_CACHE_URL",
            "redis://redis:6379/1",
        ),
    }
}

# Admins sign in with a password (S2-01); everyone else uses phone codes.
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation."
        "UserAttributeSimilarityValidator"
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Manila"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"

# Product and shop photos (M3): public files under MEDIA_URL. Caddy serves
# /media/* straight from the shared volume; Django serves them only in DEBUG.
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(os.getenv("MEDIA_ROOT", str(BASE_DIR / "media")))

# ID photos, licenses and selfies (plan 15): private files, never served by
# a URL. Admins open them through an authenticated endpoint. Moving them to
# the private R2 bucket is a storage swap here (S1-03).
PRIVATE_MEDIA_ROOT = Path(
    os.getenv("PRIVATE_MEDIA_ROOT", str(BASE_DIR / "private_media"))
)
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    "private": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
        "OPTIONS": {"location": str(PRIVATE_MEDIA_ROOT), "base_url": None},
    },
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Signed-in by default (#5). A public endpoint says AllowAny explicitly.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
}

SPECTACULAR_SETTINGS = {
    "TITLE": "OpenNow API",
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    # Match backend/openapi.yaml, the committed contract (S1-07).
    "OAS_VERSION": "3.1.0",
    # Stable names for choice sets that share a field name across models.
    "ENUM_NAME_OVERRIDES": {
        "OrderStatusEnum": "orders.models.Order.Status",
        "AccountStatusEnum": "accounts.models.Account.Status",
        "ShopStatusEnum": "catalog.models.Shop.Status",
    },
}

# Beat schedules run on Manila time (#6).
CELERY_TIMEZONE = TIME_ZONE
CELERY_ENABLE_UTC = True
# Timed jobs (Manila time). Monthly bills on the 1st; the unpaid pause daily.
CELERY_BEAT_SCHEDULE = {
    "admin-weekly-summary": {
        "task": "accounts.tasks.send_admin_weekly",
        "schedule": crontab(minute=0, hour=8, day_of_week=1),
    },
    "admin-setup-cleanup": {
        "task": "accounts.tasks.switch_off_unset_admins",
        "schedule": crontab(minute=20, hour=3),
    },
    "delete-old-notifications": {
        "task": "notifications.tasks.delete_old_notifications",
        "schedule": crontab(minute=45, hour=3),
    },
    "online-payment-checks": {
        "task": "orders.tasks.online_payment_checks",
        "schedule": crontab(minute="*/2"),
    },
    "expire-suki-points": {
        "task": "loyalty.tasks.expire_suki_points",
        "schedule": crontab(minute=30, hour=2),
    },
    "recompute-tiers": {
        "task": "accounts.tasks.recompute_tiers",
        "schedule": crontab(minute=15, hour=2),
    },
    "chat-unread-sms": {
        "task": "chat.tasks.text_unread_chats",
        "schedule": crontab(minute="*"),
    },
    "chat-cleanup": {
        "task": "chat.tasks.delete_old_chats",
        "schedule": crontab(minute=55, hour=3),
    },
    "discount-id-cleanup": {
        "task": "accounts.tasks.delete_old_discount_ids",
        "schedule": crontab(minute=50, hour=3),
    },
    "shop-document-expiry": {
        "task": "shops.tasks.check_document_expiry",
        "schedule": crontab(minute=30, hour=8),
    },
    "delete-old-proof-photos": {
        "task": "riders.tasks.delete_old_proof_photos",
        "schedule": crontab(minute=15, hour=3),
    },
    "monthly-bills": {
        "task": "billing.tasks.make_monthly_bills",
        "schedule": crontab(minute=30, hour=0, day_of_month=1),
    },
    "checkin-reminders": {
        "task": "shops.tasks.checkin_reminders",
        "schedule": crontab(minute="*/5"),
    },
    "prune-idempotency-keys": {
        "task": "core.prune_idempotency_keys",
        "schedule": crontab(minute=15, hour=3),
    },
    "end-rider-holds": {
        "task": "riders.tasks.end_holds",
        "schedule": crontab(minute="*/5"),
    },
    "pause-unpaid-stores": {
        "task": "billing.tasks.pause_unpaid_stores",
        "schedule": crontab(minute=0, hour=6),
    },
}
CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", "redis://127.0.0.1:6379/0")
# UI18-4: instant updates (Redis pub/sub; channels are not per database).
EVENTS_REDIS_URL = os.getenv("EVENTS_REDIS_URL", CELERY_BROKER_URL)
CELERY_RESULT_BACKEND = os.getenv(
    "CELERY_RESULT_BACKEND",
    CELERY_BROKER_URL,
)

SEMAPHORE_API_KEY = os.getenv("SEMAPHORE_API_KEY", "")
SEMAPHORE_SENDER_NAME = os.getenv("SEMAPHORE_SENDER_NAME", "")
# Local development stand-in: print texts to the worker log instead of
# sending them through Semaphore. Never set this in staging or production.
SMS_CONSOLE = os.getenv("SMS_CONSOLE", "false").lower() == "true"

SESSION_COOKIE_HTTPONLY = True
# Show the e2e/load test shops (+63999 owners) in customer lists (F2).
E2E_SHOW_TEST_SHOPS = os.getenv("E2E_SHOW_TEST_SHOPS", "false").lower() == "true"
# Cloudflare Turnstile (S2-02.1). Empty: the bot check is skipped.
TURNSTILE_SECRET_KEY = os.getenv("TURNSTILE_SECRET_KEY", "")

# RD1: our own OSRM for in-app directions (compose profile "routing").
# Empty: riders get a straight line and the distance.
OSRM_URL = os.getenv("OSRM_URL", "")
# Admin APIs need a password + authenticator sign-in (S2-01.1).
ADMIN_MFA_REQUIRED = os.getenv("ADMIN_MFA_REQUIRED", "true").lower() == "true"
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"

# Error reports to Sentry when SENTRY_DSN is set (S3-01.1).
from core.observability import init_sentry  # noqa: E402

init_sentry(os.environ)

# UI28-2: secure cookies, HSTS and safe headers (HTTPS-only flags in production).
from core.security_settings import security_settings  # noqa: E402

globals().update(security_settings(DJANGO_ENV))

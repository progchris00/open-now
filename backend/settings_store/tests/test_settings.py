from __future__ import annotations

import os
import sys
from pathlib import Path
from uuid import uuid4

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.test_settings"

    import django

    django.setup()


@pytest.fixture(scope="session", autouse=True)
def migrated_database() -> None:
    configure_django()

    from django.core.management import call_command

    call_command("migrate", interactive=False, verbosity=0)


@pytest.fixture
def admin_client(migrated_database):
    from django.contrib.auth import get_user_model
    from rest_framework.test import APIClient

    from audit.models import AuditLog

    user = get_user_model().objects.create_user(
        username=f"settings-admin-{uuid4().hex}",
        password="test-password",
        is_staff=True,
    )
    client = APIClient()
    client.force_authenticate(user=user)

    yield client, user

    if not AuditLog.objects.filter(who=user).exists():
        user.delete()


def _settings_by_key(response) -> dict[str, dict[str, object]]:
    return {setting["key"]: setting for setting in response.json()}


def test_seeded_defaults_match_example_values(admin_client) -> None:
    client, _ = admin_client

    response = client.get("/api/admin/settings")

    assert response.status_code == 200
    settings = _settings_by_key(response)
    assert set(settings) == {
        "online_payment_enabled",
        "online_pay_minutes",
        "online_confirm_minutes",
        "refund_due_hours",
        "chat_sms_enabled",
        "chat_sms_after_minutes",
        "chat_sms_cooldown_minutes",
        "chat_keep_days",
        "tier_window_days",
        "tier_silver_orders",
        "tier_gold_orders",
        "tier_diamond_orders",
        "tier_min_order_value",
        "strike_days",
        "strike_cod_off_days",
        "cod_cap_basic",
        "cod_cap_silver",
        "cod_cap_gold",
        "cod_cap_diamond",
        "downpayment_percent",
        "suki_min_peso_per_point",
        "suki_max_multiplier",
        "suki_pending_hours",
        "suki_points_expire_days",
        "suki_wind_down_days",
        "area_radius_min_km",
        "area_radius_max_km",
        "in_app_directions_enabled",
        "route_cache_seconds",
        "service_fee_per_order",
        "subscription_monthly",
        "free_months",
        "bill_grace_days",
        "delivery_base_fee",
        "delivery_per_km",
        "senior_pwd_discount_percent",
        "return_fee",
        "limit_new_customer",
        "limit_regular",
        "open_orders_new",
        "open_orders_regular",
        "otp_expiry_minutes",
        "session_days",
        "approval_target_days",
        "checkin_lead_minutes",
        "checkin_reminder_minutes",
        "product_photo_max_mb",
        "senior_pwd_discount_min_percent",
        "delivery_max_km",
        "pickup_photo_max_mb",
        "proof_photo_keep_days",
        "delivery_fee_round_to",
        "shop_staff_max",
        "shop_min_products",
        "status_undo_minutes",
        "notification_keep_days",
        "survey_max_prompts",
        "saved_addresses_max",
        "discount_id_keep_days",
        "review_window_days",
        "review_min_count",
        "document_reminder_days",
        "document_grace_days",
        "first_order_autopause_minutes",
        "accept_minutes",
        "order_code_minutes",
        "offer_minutes",
        "offer_max_tries",
        "no_rider_cancel_minutes",
        "pickup_reassign_minutes",
        "failed_calls",
        "failed_wait_minutes",
        "delivery_photo_required",
        "sms_max_retries",
        "sms_retry_backoff_seconds",
        "sms_retry_backoff_multiplier",
        "sms_request_timeout_seconds",
        "otp_max_attempts",
        "otp_block_minutes",
        "otp_resend_seconds",
        "id_photo_max_mb",
        "rider_orientation_url",
        "unusual_item_quantity",
        "unusual_orders_per_hour",
        "idempotency_key_days",
    }
    assert settings["service_fee_per_order"]["value"] == 5
    assert settings["online_payment_enabled"]["value"] is True


def test_every_seeded_setting_has_a_rule(admin_client) -> None:
    from settings_store.views import RULES

    client, _ = admin_client
    response = client.get("/api/admin/settings")

    assert response.status_code == 200
    seeded = {setting["key"] for setting in response.json()}
    assert seeded == set(RULES)


def test_setting_without_rule_returns_bad_request(
    admin_client,
    monkeypatch,
) -> None:
    from settings_store.views import RULES

    client, _ = admin_client
    monkeypatch.delitem(RULES, "service_fee_per_order")

    response = client.patch(
        "/api/admin/settings/service_fee_per_order",
        {"value": 8},
        format="json",
    )

    assert response.status_code == 400
    assert response.json() == {"value": ["This setting has no validation rule yet."]}


def test_rejects_wrong_type_and_negative_values(admin_client) -> None:
    client, _ = admin_client

    for value in ("abc", -5, True):
        response = client.patch(
            "/api/admin/settings/service_fee_per_order",
            {"value": value},
            format="json",
        )

        assert response.status_code == 400
        settings = _settings_by_key(client.get("/api/admin/settings"))
        assert settings["service_fee_per_order"]["value"] == 5


def test_change_is_audited(admin_client) -> None:
    from django.db import transaction

    from audit.models import AuditLog
    from settings_store.cache import invalidate_settings_cache

    client, admin = admin_client

    try:
        with transaction.atomic():
            response = client.patch(
                "/api/admin/settings/service_fee_per_order",
                {"value": 8},
                format="json",
            )

            assert response.status_code == 200
            assert response.json()["key"] == "service_fee_per_order"
            assert response.json()["value"] == 8

            assert AuditLog.objects.filter(
                who=admin,
                what="setting.value",
                target_type="settings_store.setting",
                target_id="service_fee_per_order",
                before=5,
                after=8,
            ).exists()
            transaction.set_rollback(True)
    finally:
        invalidate_settings_cache()


def test_online_payment_switch_takes_only_true_or_false(admin_client) -> None:
    """P1: online_payment_enabled replaced the locked payment_method."""
    client, _ = admin_client

    response = client.patch(
        "/api/admin/settings/online_payment_enabled",
        {"value": "online"},
        format="json",
    )

    assert response.status_code == 400
    settings = _settings_by_key(client.get("/api/admin/settings"))
    assert "payment_method" not in settings


def test_settings_cached_and_invalidated(admin_client) -> None:
    client, _ = admin_client
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    from settings_store.cache import get_setting

    initial = client.get("/api/admin/settings")
    assert initial.status_code == 200
    assert _settings_by_key(initial)["service_fee_per_order"]["value"] == 5
    assert get_setting("service_fee_per_order") == 5

    with CaptureQueriesContext(connection) as queries:
        repeated = client.get("/api/admin/settings")

    assert repeated.status_code == 200
    assert not any("settings_store_setting" in query["sql"] for query in queries)

    try:
        changed = client.patch(
            "/api/admin/settings/service_fee_per_order",
            {"value": 9},
            format="json",
        )
        assert changed.status_code == 200

        with CaptureQueriesContext(connection) as queries:
            refreshed = client.get("/api/admin/settings")

        assert refreshed.status_code == 200
        assert _settings_by_key(refreshed)["service_fee_per_order"]["value"] == 9
        assert any("settings_store_setting" in query["sql"] for query in queries)
        assert get_setting("service_fee_per_order") == 9
    finally:
        client.patch(
            "/api/admin/settings/service_fee_per_order",
            {"value": 5},
            format="json",
        )


def test_settings_endpoints_are_admin_only() -> None:
    configure_django()

    from django.contrib.auth import get_user_model
    from rest_framework.test import APIClient

    client = APIClient()
    assert client.get("/api/admin/settings").status_code == 403
    assert (
        client.patch(
            "/api/admin/settings/service_fee_per_order",
            {"value": 8},
            format="json",
        ).status_code
        == 403
    )

    user = get_user_model().objects.create_user(
        username="settings-non-admin",
        password="test-password",
    )
    try:
        client.force_authenticate(user=user)
        assert client.get("/api/admin/settings").status_code == 403
        assert (
            client.patch(
                "/api/admin/settings/service_fee_per_order",
                {"value": 8},
                format="json",
            ).status_code
            == 403
        )
    finally:
        user.delete()


def test_settings_endpoints_are_in_the_schemathesis_contract() -> None:
    configure_django()

    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json",
        get_wsgi_application(),
    )

    get_settings = schema["/api/admin/settings"]["GET"]
    patch_setting = schema["/api/admin/settings/{key}"]["PATCH"]

    assert get_settings is not None
    assert patch_setting is not None

    case = get_settings.Case()
    case.call_and_validate()

    patch_case = patch_setting.Case()
    patch_case.path_parameters = {"key": "service_fee_per_order"}
    patch_case.body = {"value": 6}
    patch_case.call_and_validate()


def test_every_setting_explains_itself(admin_client) -> None:
    """Audit R3: the Settings page says what each value does, in plain words."""
    client, _ = admin_client
    settings = {row["key"]: row for row in client.get("/api/admin/settings").json()}

    missing = [
        key for key, row in settings.items() if len(row.get("description", "")) < 15
    ]
    assert missing == []
    unusual = settings["unusual_item_quantity"]["description"]
    assert "unusual" in unusual.lower() and "confirm" in unusual.lower()
    assert "hour" in settings["unusual_orders_per_hour"]["description"]

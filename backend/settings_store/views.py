import math

from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.permissions import IsAdmin
from audit.log import record

from .cache import get_cached_settings, invalidate_settings_cache
from .descriptions import DESCRIPTIONS
from .models import Setting
from .serializers import SettingSerializer, SettingUpdateSerializer

RULES = {
    "service_fee_per_order": {"type": (int, float), "min": 0},
    "subscription_monthly": {"type": (int, float), "min": 0},
    "free_months": {"type": int, "min": 0},
    "bill_grace_days": {"type": int, "min": 0},
    "delivery_base_fee": {"type": (int, float), "min": 0},
    "delivery_per_km": {"type": (int, float), "min": 0},
    "senior_pwd_discount_min_percent": {
        "type": (int, float),
        "min": 0,
        "max": 100,
    },
    "senior_pwd_discount_percent": {
        "type": (int, float),
        "min": 0,
        "max": 100,
    },
    "return_fee": {"type": (int, float), "min": 0},
    "limit_new_customer": {"type": (int, float), "min": 0},
    "limit_regular": {"type": (int, float), "min": 0},
    "open_orders_new": {"type": int, "min": 0},
    "open_orders_regular": {"type": int, "min": 0},
    "otp_expiry_minutes": {"type": int, "min": 1},
    "session_days": {"type": int, "min": 1},
    "approval_target_days": {"type": int, "min": 1},
    "checkin_lead_minutes": {"type": int, "min": 0},
    "checkin_reminder_minutes": {"type": int, "min": 0},
    "product_photo_max_mb": {"type": int, "min": 1, "max": 20},
    "delivery_max_km": {"type": (int, float), "min": 0},
    "pickup_photo_max_mb": {"type": int, "min": 1, "max": 20},
    "proof_photo_keep_days": {"type": int, "min": 7, "max": 3650},
    "delivery_fee_round_to": {"type": int, "min": 0, "max": 20},
    "shop_staff_max": {"type": int, "min": 0, "max": 50},
    "shop_min_products": {"type": int, "min": 0, "max": 100},
    "status_undo_minutes": {"type": int, "min": 0, "max": 15},
    "notification_keep_days": {"type": int, "min": 1, "max": 365},
    "survey_max_prompts": {"type": int, "min": 0, "max": 10},
    "saved_addresses_max": {"type": int, "min": 1, "max": 20},
    "discount_id_keep_days": {"type": int, "min": 7, "max": 365},
    "review_window_days": {"type": int, "min": 1, "max": 60},
    "review_min_count": {"type": int, "min": 1, "max": 50},
    "online_payment_enabled": {"type": bool},
    "online_pay_minutes": {"type": int, "min": 5, "max": 60},
    "online_confirm_minutes": {"type": int, "min": 5, "max": 60},
    "refund_due_hours": {"type": int, "min": 1, "max": 72},
    "chat_sms_enabled": {"type": bool},
    "chat_sms_after_minutes": {"type": int, "min": 1, "max": 120},
    "chat_sms_cooldown_minutes": {"type": int, "min": 5, "max": 1440},
    "chat_keep_days": {"type": int, "min": 30, "max": 730},
    "tier_window_days": {"type": int, "min": 30, "max": 730},
    "tier_silver_orders": {"type": int, "min": 1, "max": 500},
    "tier_gold_orders": {"type": int, "min": 1, "max": 500},
    "tier_diamond_orders": {"type": int, "min": 1, "max": 1000},
    "tier_min_order_value": {"type": (int, float), "min": 0},
    "strike_days": {"type": int, "min": 7, "max": 365},
    "strike_cod_off_days": {"type": int, "min": 1, "max": 365},
    "cod_cap_basic": {"type": (int, float), "min": 0},
    "cod_cap_silver": {"type": (int, float), "min": 0},
    "cod_cap_gold": {"type": (int, float), "min": 0},
    "cod_cap_diamond": {"type": (int, float), "min": 0},
    "downpayment_percent": {"type": int, "min": 10, "max": 100},
    "suki_min_peso_per_point": {"type": (int, float), "min": 1},
    "suki_max_multiplier": {"type": (int, float), "min": 1, "max": 5},
    "suki_pending_hours": {"type": int, "min": 0, "max": 168},
    "suki_points_expire_days": {"type": int, "min": 30, "max": 1095},
    "suki_wind_down_days": {"type": int, "min": 0, "max": 180},
    "area_radius_min_km": {"type": (int, float), "min": 0.5, "max": 10},
    "area_radius_max_km": {"type": (int, float), "min": 5, "max": 100},
    "in_app_directions_enabled": {"type": bool},
    "delivery_photo_required": {"type": bool},
    "route_cache_seconds": {"type": int, "min": 10, "max": 600},
    "document_reminder_days": {"type": str},
    "document_grace_days": {"type": int, "min": 0, "max": 365},
    "first_order_autopause_minutes": {"type": int, "min": 0},
    "accept_minutes": {"type": int, "min": 0},
    "order_code_minutes": {"type": int, "min": 1, "max": 60},
    "unusual_item_quantity": {"type": int, "min": 2},
    "unusual_orders_per_hour": {"type": int, "min": 2},
    "idempotency_key_days": {"type": int, "min": 1},
    "offer_minutes": {"type": int, "min": 0},
    "offer_max_tries": {"type": int, "min": 1},
    "no_rider_cancel_minutes": {"type": int, "min": 0},
    "pickup_reassign_minutes": {"type": int, "min": 0},
    "failed_calls": {"type": int, "min": 1},
    "failed_wait_minutes": {"type": int, "min": 0},
    "sms_max_retries": {"type": int, "min": 0},
    "sms_retry_backoff_seconds": {"type": int, "min": 0},
    "sms_retry_backoff_multiplier": {"type": int, "min": 1},
    "sms_request_timeout_seconds": {"type": int, "min": 1},
    "otp_max_attempts": {"type": int, "min": 1},
    "otp_block_minutes": {"type": int, "min": 1},
    "otp_resend_seconds": {"type": int, "min": 0},
    "id_photo_max_mb": {"type": int, "min": 1},
    "rider_orientation_url": {"type": str},
}


@extend_schema(
    operation_id="getAdminSettings",
    summary="List admin settings",
    responses={
        status.HTTP_200_OK: SettingSerializer(many=True),
        status.HTTP_403_FORBIDDEN: OpenApiResponse(
            description="User is not an administrator"
        ),
    },
)
@api_view(["GET"])
@permission_classes([IsAdmin])
def admin_settings(request) -> Response:
    del request
    return Response(
        [
            {**setting, "description": DESCRIPTIONS.get(setting["key"], "")}
            for setting in get_cached_settings()
        ]
    )


@extend_schema(
    operation_id="patchAdminSetting",
    summary="Update an admin setting",
    request=SettingUpdateSerializer,
    responses={
        status.HTTP_200_OK: SettingSerializer,
        status.HTTP_400_BAD_REQUEST: OpenApiResponse(
            description="Invalid value or locked setting"
        ),
        status.HTTP_403_FORBIDDEN: OpenApiResponse(
            description="User is not an administrator"
        ),
        status.HTTP_404_NOT_FOUND: OpenApiResponse(
            description="Setting does not exist"
        ),
    },
)
@api_view(["PATCH"])
@permission_classes([IsAdmin])
def admin_setting(request, key: str) -> Response:
    setting = get_object_or_404(Setting, pk=key)
    serializer = SettingUpdateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    value = serializer.validated_data["value"]
    rule = RULES.get(key)
    if rule is None:
        return Response(
            {"value": ["This setting has no validation rule yet."]},
            status=status.HTTP_400_BAD_REQUEST,
        )

    expected_type = rule["type"]
    if expected_type is bool:
        invalid_type = not isinstance(value, bool)
    else:
        invalid_type = isinstance(value, bool) or not isinstance(value, expected_type)
    if isinstance(value, float) and not math.isfinite(value):
        invalid_type = True
    if invalid_type:
        return Response(
            {"value": ["Value has an invalid type."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if "choices" in rule and value not in rule["choices"]:
        return Response(
            {"value": ["Choose one of the allowed values."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if "min" in rule and value < rule["min"]:
        return Response(
            {"value": [f"Value must be at least {rule['min']}."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if "max" in rule and value > rule["max"]:
        return Response(
            {"value": [f"Value must be at most {rule['max']}."]},
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic():
        before = setting.value
        setting.value = value
        setting.updated_by = request.user
        setting.save(update_fields=["value", "updated_by", "updated_at"])
        record(
            who=request.user,
            what="setting.value",
            target=setting,
            before=before,
            after=value,
        )
        transaction.on_commit(invalidate_settings_cache)

    return Response(SettingSerializer(setting).data)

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
from .registry import GROUPS, SETTINGS, meta
from .serializers import (
    SettingGroupSerializer,
    SettingSerializer,
    SettingUpdateSerializer,
)

# UI14-1: the rules come from the registry (one place for every setting).
RULES = {key: spec.rule() for key, spec in SETTINGS.items()}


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
            {
                **setting,
                "description": DESCRIPTIONS.get(setting["key"], ""),
                **meta(setting["key"]),
            }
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
    if rule.get("url") and value and not value.startswith(("https://", "http://")):
        return Response(
            {"value": ["Enter a link starting with https://"]},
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


@extend_schema(
    operation_id="getAdminSettingGroups",
    summary="The setting groups, in display order",
    responses=SettingGroupSerializer(many=True),
)
@api_view(["GET"])
@permission_classes([IsAdmin])
def admin_setting_groups(request) -> Response:
    del request
    return Response([g.__dict__ for g in GROUPS])

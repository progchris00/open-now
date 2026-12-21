"""C6: the customer's welcome survey answers (Account → Preferences)."""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from settings_store.cache import get_setting

from .models import Category, CustomerPreference


class OptionSerializer(serializers.Serializer):
    slug = serializers.CharField()
    name = serializers.CharField()


class OptionsSerializer(serializers.Serializer):
    categories = OptionSerializer(many=True)


class PreferenceSerializer(serializers.Serializer):
    categories = serializers.ListField(
        child=serializers.CharField(max_length=60), required=False, max_length=20
    )
    order_for = serializers.ChoiceField(
        choices=CustomerPreference.OrderFor.choices, required=False, allow_blank=True
    )
    times = serializers.ListField(
        child=serializers.ChoiceField(choices=CustomerPreference.TIMES),
        required=False,
        max_length=5,
    )
    budget = serializers.ChoiceField(
        choices=CustomerPreference.Budget.choices, required=False, allow_blank=True
    )

    def validate_categories(self, slugs):
        live = set(Category.objects.values_list("slug", flat=True))
        unknown = [slug for slug in slugs if slug not in live]
        if unknown:
            raise serializers.ValidationError(
                f"Unknown categories: {', '.join(unknown)}"
            )
        return list(dict.fromkeys(slugs))


class PreferenceStateSerializer(PreferenceSerializer):
    ask = serializers.BooleanField()
    options = OptionsSerializer()


def state(user) -> dict:
    prefs = CustomerPreference.objects.filter(user=user).first()
    live = list(Category.objects.order_by("position", "name").values("slug", "name"))
    slugs = {row["slug"] for row in live}
    ask = prefs is None or (
        prefs.answered_at is None
        and prefs.skipped < int(get_setting("survey_max_prompts"))
    )
    return {
        # A deleted category's saved answer is simply ignored.
        "categories": [
            slug for slug in (prefs.categories if prefs else []) if slug in slugs
        ],
        "order_for": prefs.order_for if prefs else "",
        "times": prefs.times if prefs else [],
        "budget": prefs.budget if prefs else "",
        "ask": ask,
        "options": {"categories": live},
    }


class PreferencesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="getPreferences", responses={200: PreferenceStateSerializer}
    )
    def get(self, request):
        return Response(PreferenceStateSerializer(state(request.user)).data)

    @extend_schema(
        operation_id="savePreferences",
        request=PreferenceSerializer,
        responses={200: PreferenceStateSerializer},
    )
    def put(self, request):
        body = PreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        prefs, _ = CustomerPreference.objects.get_or_create(user=request.user)
        for key, value in body.validated_data.items():
            setattr(prefs, key, value)
        prefs.answered_at = timezone.now()
        prefs.save()
        return Response(PreferenceStateSerializer(state(request.user)).data)


class SkipPreferencesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="skipPreferences",
        request=None,
        responses={200: PreferenceStateSerializer},
    )
    def post(self, request):
        prefs, _ = CustomerPreference.objects.get_or_create(user=request.user)
        prefs.skipped += 1
        prefs.save(update_fields=["skipped"])
        return Response(PreferenceStateSerializer(state(request.user)).data)

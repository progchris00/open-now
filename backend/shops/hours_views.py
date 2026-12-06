"""Store hours, own rider (S2-05.1) and the daily check-in (S2-06.1).

For the signed-in merchant's own shop only.
"""

from datetime import datetime, timedelta

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsMerchant
from catalog.hours import checkin_on, local_now
from catalog.models import DailyCheckIn
from catalog.services import require_role
from settings_store.cache import get_setting

from .services import (
    CheckInAnswer,
    CheckInError,
    DayHours,
    change_until_hour,
    check_in,
    checkin_locked,
    set_hours,
)
from .views import own_shop_or_404


class DayHoursSerializer(serializers.Serializer):
    day = serializers.IntegerField(min_value=0, max_value=6)
    opens = serializers.TimeField(allow_null=True, format="%H:%M")
    closes = serializers.TimeField(allow_null=True, format="%H:%M")
    closed = serializers.BooleanField()

    def validate(self, data):
        if not data["closed"] and (data["opens"] is None or data["closes"] is None):
            raise serializers.ValidationError("An open day needs both times.")
        return data


class HoursSerializer(serializers.Serializer):
    days = DayHoursSerializer(many=True)
    uses_own_rider = serializers.BooleanField()

    def validate_days(self, days):
        if sorted(day["day"] for day in days) != list(range(7)):
            raise serializers.ValidationError("Give the hours of all seven days.")
        return days


class CheckInRequestSerializer(serializers.Serializer):
    answer = serializers.ChoiceField(choices=DailyCheckIn.Answer.choices)
    opens = serializers.TimeField(required=False, allow_null=True)
    closes = serializers.TimeField(required=False, allow_null=True)
    reason = serializers.ChoiceField(
        choices=DailyCheckIn.Reason.choices, required=False, allow_blank=True
    )
    message = serializers.CharField(max_length=200, required=False, allow_blank=True)
    days = serializers.IntegerField(min_value=1, max_value=30, required=False)

    def validate(self, data):
        answer = data["answer"]
        if answer == DailyCheckIn.Answer.CLOSED and not data.get("reason"):
            raise serializers.ValidationError({"reason": "Say why (kept private)."})
        if answer == DailyCheckIn.Answer.DIFFERENT and not (
            data.get("opens") and data.get("closes")
        ):
            raise serializers.ValidationError("Give today's opening and closing time.")
        return data

    def to_answer(self) -> CheckInAnswer:
        data = self.validated_data
        different = data["answer"] == DailyCheckIn.Answer.DIFFERENT
        return CheckInAnswer(
            answer=data["answer"],
            opens=data.get("opens") if different else None,
            closes=data.get("closes") if different else None,
            reason=data.get("reason", "")
            if data["answer"] == DailyCheckIn.Answer.CLOSED
            else "",
            message=data.get("message", ""),
            days=data.get("days", 1),
        )


class CheckInSerializer(serializers.Serializer):
    """Today's answer (null until answered) and today's usual hours."""

    date = serializers.DateField()
    answer = serializers.CharField(allow_null=True)
    opens = serializers.TimeField(allow_null=True, format="%H:%M")
    closes = serializers.TimeField(allow_null=True, format="%H:%M")
    reason = serializers.CharField(allow_blank=True)
    message = serializers.CharField(allow_blank=True)
    usual_opens = serializers.TimeField(allow_null=True, format="%H:%M")
    usual_closes = serializers.TimeField(allow_null=True, format="%H:%M")
    usual_closed = serializers.BooleanField()
    # M1: the question opens checkin_lead_minutes before opening time; until
    # it is answered the merchant sees only the check-in.
    window_opens_at = serializers.DateTimeField(allow_null=True)
    # M2: today's answer can be changed until change_until (HH:MM).
    change_until = serializers.CharField()
    locked = serializers.BooleanField()
    must_answer = serializers.BooleanField()


def hours_body(shop) -> dict:
    return {
        "days": [
            {"day": h.day, "opens": h.opens, "closes": h.closes, "closed": h.closed}
            for h in shop.hours.order_by("day")
        ],
        "uses_own_rider": shop.uses_own_rider,
    }


def checkin_window(usual, local) -> datetime | None:
    """When today's question opens: opening time minus checkin_lead_minutes
    (M1). None on a day the shop is usually closed."""
    if usual is None or usual.closed or usual.opens is None:
        return None
    opens = datetime.combine(local.date(), usual.opens, tzinfo=local.tzinfo)
    return opens - timedelta(minutes=int(get_setting("checkin_lead_minutes")))


def checkin_body(shop, now=None) -> dict:
    local = local_now(now)
    usual = shop.hours.filter(day=local.weekday()).first()
    today = checkin_on(shop, local.date())
    window = checkin_window(usual, local)
    return {
        "window_opens_at": window,
        "change_until": f"{change_until_hour():02d}:00",
        "locked": checkin_locked(shop, now),
        "must_answer": today is None and window is not None and local >= window,
        "date": local.date(),
        "answer": today.answer if today else None,
        "opens": today.opens if today else None,
        "closes": today.closes if today else None,
        "reason": today.private_reason if today else "",
        "message": today.customer_message if today else "",
        "usual_opens": usual.opens if usual else None,
        "usual_closes": usual.closes if usual else None,
        "usual_closed": usual.closed if usual else True,
    }


class HoursView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getShopHours", responses={200: HoursSerializer})
    def get(self, request):
        return Response(HoursSerializer(hours_body(own_shop_or_404(request.user))).data)

    @extend_schema(
        operation_id="setShopHours",
        request=HoursSerializer,
        responses={200: HoursSerializer},
    )
    def put(self, request):
        require_role(request.user, "manager")
        shop = own_shop_or_404(request.user)
        body = HoursSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        set_hours(
            shop,
            [DayHours(**day) for day in body.validated_data["days"]],
            body.validated_data["uses_own_rider"],
            by=request.user,
        )
        return Response(HoursSerializer(hours_body(shop)).data)


class CheckInView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getCheckIn", responses={200: CheckInSerializer})
    def get(self, request):
        return Response(
            CheckInSerializer(checkin_body(own_shop_or_404(request.user))).data
        )

    @extend_schema(
        operation_id="answerCheckIn",
        request=CheckInRequestSerializer,
        responses={200: CheckInSerializer},
    )
    def post(self, request):
        shop = own_shop_or_404(request.user)
        body = CheckInRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            check_in(shop, body.to_answer(), by=request.user)
        except CheckInError as error:
            return Response({"code": error.code, "detail": str(error)}, status=409)
        return Response(CheckInSerializer(checkin_body(shop)).data)

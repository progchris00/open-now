"""Z2: the privacy notice (RA 10173). Retention days come from the live
settings so the notice never disagrees with what the jobs delete."""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from settings_store.cache import get_setting


class SectionSerializer(serializers.Serializer):
    title = serializers.CharField()
    body = serializers.CharField()


class PrivacySerializer(serializers.Serializer):
    sections = SectionSerializer(many=True)


def sections() -> list[dict]:
    def days(key: str) -> str:
        return f"{int(get_setting(key))} days"

    return [
        {
            "title": "What we collect",
            "body": (
                "Your mobile number (checked by SMS code), your name, delivery "
                "addresses and map pin, and your orders. We ask only for what a "
                "delivery needs."
            ),
        },
        {
            "title": "Senior/PWD ID",
            "body": (
                "Only if you claim the discount, and only after you agree. The shop "
                "of that order can see it for 7 days; it is deleted "
                f"{days('discount_id_keep_days')} after you remove it. Every time "
                "someone opens it, it is logged."
            ),
        },
        {
            "title": "Chat with shops",
            "body": (
                "Your messages are seen by you and the shop. Our team reads a chat "
                "only if it is reported or linked to a complaint, and each read is "
                f"logged. Messages are deleted after {days('chat_keep_days')}."
            ),
        },
        {
            "title": "Online payments",
            "body": (
                "You pay the shop directly with its own QR; Openow never holds your "
                "money. We keep the payment reference and proof you send so the shop "
                "can check it and so complaints can be settled."
            ),
        },
        {
            "title": "Photos and notifications",
            "body": (
                "Pickup proof photos are deleted after "
                f"{days('proof_photo_keep_days')}; notifications after "
                f"{days('notification_keep_days')}."
            ),
        },
        {
            "title": "Your rights",
            "body": (
                "You can see and change your details on Account, and delete your "
                "account there. Orders keep 'Deleted customer' for the shop's "
                "records. Questions: contact Openow support."
            ),
        },
    ]


class PrivacyView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(operation_id="getPrivacyNotice", responses={200: PrivacySerializer})
    def get(self, request):
        return Response(PrivacySerializer({"sections": sections()}).data)

"""P1: online payment endpoints (customer pays, shop confirms or refunds)
and the shop's own payment QRs (owner only, SMS code, admin approval)."""

from __future__ import annotations

from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanOrder, IsAdmin, IsMerchant, account_of
from audit.log import record
from catalog.models import PaymentQr
from catalog.services import merchant_shop, require_role
from core.private_files import private_file
from settings_store.cache import get_setting

from . import payments
from .models import Order

MAX_QRS = 2


class PaymentErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


def refused(error: payments.PaymentError, code=status.HTTP_409_CONFLICT) -> Response:
    return Response({"code": error.code, "detail": str(error)}, status=code)


class PaySerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=60)
    proof = serializers.FileField(required=False)


class PaymentStateSerializer(serializers.Serializer):
    payment_status = serializers.CharField()


def state(order: Order) -> Response:
    return Response({"payment_status": order.payment_status})


class PayView(APIView):
    permission_classes = [CanOrder]
    parser_classes = [MultiPartParser, JSONParser]

    @extend_schema(
        operation_id="payMyOrder",
        request={"multipart/form-data": PaySerializer},
        responses={200: PaymentStateSerializer, 409: PaymentErrorSerializer},
    )
    def post(self, request, id: int):
        body = PaySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = payments.submit_payment(
                id,
                customer=request.user,
                reference=body.validated_data["reference"],
                proof=body.validated_data.get("proof"),
            )
        except Order.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except payments.PaymentError as error:
            return refused(error)
        return state(order)


class OrderQrView(APIView):
    """The shop's approved QR, shown only on the customer's own order page
    once the shop accepted it."""

    permission_classes = [CanOrder]

    @extend_schema(operation_id="getMyOrderPaymentQr", responses={200: bytes})
    def get(self, request, id: int):
        order = get_object_or_404(
            Order, pk=id, customer=request.user, payment_method="online"
        )
        qr = payments.live_qrs(order.shop).first()
        if qr is None or order.status != Order.Status.ACCEPTED:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return private_file(qr.image)


def _shop_order(request, id: int) -> Order:
    from .merchant_views import shop_orders

    return get_object_or_404(shop_orders(request.user), pk=id)


class PaymentReceivedView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="confirmOnlinePayment",
        request=None,
        responses={200: PaymentStateSerializer, 409: PaymentErrorSerializer},
    )
    def post(self, request, id: int):
        order = _shop_order(request, id)
        try:
            order = payments.confirm_payment(order.pk, by=request.user)
        except payments.PaymentError as error:
            return refused(error)
        return state(order)


class NoteSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class PaymentNotReceivedView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="onlinePaymentNotReceived",
        request=NoteSerializer,
        responses={200: PaymentStateSerializer, 409: PaymentErrorSerializer},
    )
    def post(self, request, id: int):
        order = _shop_order(request, id)
        body = NoteSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = payments.not_received(
                order.pk, by=request.user, note=body.validated_data.get("note", "")
            )
        except payments.PaymentError as error:
            return refused(error)
        return state(order)


class RefundSerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=60)


class RefundView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="refundOnlinePayment",
        request=RefundSerializer,
        responses={200: PaymentStateSerializer, 409: PaymentErrorSerializer},
    )
    def post(self, request, id: int):
        order = _shop_order(request, id)
        body = RefundSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = payments.refund(
                order.pk, reference=body.validated_data["reference"], by=request.user
            )
        except payments.PaymentError as error:
            return refused(error)
        return state(order)


class PaymentProofView(APIView):
    """The shop sees the customer's screenshot (never proof on its own)."""

    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getOrderPaymentProof", responses={200: bytes})
    def get(self, request, id: int):
        order = _shop_order(request, id)
        if not order.payment_proof:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return private_file(order.payment_proof)


# --- The shop's QRs ----------------------------------------------------------


class PaymentQrSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentQr
        fields = [
            "id",
            "provider",
            "account_name",
            "number_last4",
            "status",
            "reason",
            "created_at",
        ]


class QrUploadSerializer(serializers.Serializer):
    provider = serializers.ChoiceField(choices=PaymentQr.Provider.choices)
    account_name = serializers.CharField(min_length=2, max_length=120)
    number_last4 = serializers.RegexField(r"^\d{0,4}$", required=False, default="")
    image = serializers.FileField()
    code = serializers.CharField(max_length=10)


class QrCodeView(APIView):
    """Text a code to the owner before a QR upload (re-check identity)."""

    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="sendPaymentQrCode", request=None, responses={200: None}
    )
    def post(self, request):
        from accounts.services import SignInError, request_code

        require_role(request.user, "owner")
        try:
            request_code(account_of(request.user).mobile)
        except SignInError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        return Response({"sent": True})


class QrListView(APIView):
    permission_classes = [IsMerchant]
    parser_classes = [MultiPartParser]

    @extend_schema(
        operation_id="listPaymentQrs", responses={200: PaymentQrSerializer(many=True)}
    )
    def get(self, request):
        shop = merchant_shop(request.user)
        return Response(PaymentQrSerializer(shop.payment_qrs.all(), many=True).data)

    @extend_schema(
        operation_id="uploadPaymentQr",
        request={"multipart/form-data": QrUploadSerializer},
        responses={201: PaymentQrSerializer, 400: PaymentErrorSerializer},
    )
    def post(self, request):
        from accounts.services import spend_code
        from core.images import ImageError, compress

        require_role(request.user, "owner")
        shop = merchant_shop(request.user)
        body = QrUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        mobile = account_of(request.user).mobile
        with transaction.atomic():
            ok = spend_code(mobile, data["code"])
        if not ok:
            return Response(
                {
                    "code": "invalid_code",
                    "detail": "That code is wrong or has expired.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        live = shop.payment_qrs.exclude(status__in=["rejected", "replaced"])
        if (
            live.exclude(provider=data["provider"])
            .values("provider")
            .distinct()
            .count()
            >= MAX_QRS
        ):
            return Response(
                {"code": "qr_limit", "detail": "Up to 2 payment QRs."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            content, extension = compress(
                data["image"], "qr", max_mb=float(get_setting("id_photo_max_mb"))
            )
        except ImageError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        qr = PaymentQr(
            shop=shop,
            provider=data["provider"],
            account_name=data["account_name"].strip(),
            number_last4=data["number_last4"],
        )
        qr.image.save(f"qr-{shop.pk}{extension}", content, save=False)
        qr.save()
        record(who=request.user, what="shop.payment_qr_uploaded", target=shop)
        payments._tell_owner_qr_changed(shop)
        return Response(PaymentQrSerializer(qr).data, status=status.HTTP_201_CREATED)


class QrFileView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getPaymentQrFile", responses={200: bytes})
    def get(self, request, id: int):
        qr = get_object_or_404(PaymentQr, pk=id, shop=merchant_shop(request.user))
        return private_file(qr.image)


class AdminQrSerializer(PaymentQrSerializer):
    shop_id = serializers.IntegerField()
    shop_name = serializers.CharField(source="shop.name")
    owner_name = serializers.CharField(source="shop.owner.account.name")

    class Meta(PaymentQrSerializer.Meta):
        fields = [
            *PaymentQrSerializer.Meta.fields,
            "shop_id",
            "shop_name",
            "owner_name",
        ]


class AdminQrListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListPaymentQrs",
        responses={200: AdminQrSerializer(many=True)},
    )
    def get(self, request):
        rows = PaymentQr.objects.filter(status="pending").select_related("shop")
        return Response(AdminQrSerializer(rows, many=True).data)


class AdminQrFileView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminGetPaymentQrFile", responses={200: bytes})
    def get(self, request, id: int):
        qr = get_object_or_404(PaymentQr, pk=id)
        record(who=request.user, what="shop.payment_qr_viewed", target=qr.shop)
        return private_file(qr.image)


class ReviewQrSerializer(serializers.Serializer):
    approve = serializers.BooleanField()
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True)


class AdminQrReviewView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReviewPaymentQr",
        request=ReviewQrSerializer,
        responses={200: PaymentQrSerializer},
    )
    def post(self, request, id: int):
        body = ReviewQrSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        approve = body.validated_data["approve"]
        reason = body.validated_data.get("reason", "").strip()
        if not approve and not reason:
            return Response(
                {"code": "reason_required", "detail": "Say why the QR is rejected."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            qr = get_object_or_404(PaymentQr.objects.select_for_update(), pk=id)
            if approve:
                PaymentQr.objects.filter(
                    shop=qr.shop, provider=qr.provider, status="approved"
                ).exclude(pk=qr.pk).update(status="replaced")
            qr.status = "approved" if approve else "rejected"
            qr.reason = "" if approve else reason
            qr.reviewed_by = request.user
            qr.save(update_fields=["status", "reason", "reviewed_by"])
        record(
            who=request.user,
            what="shop.payment_qr_reviewed",
            target=qr.shop,
            after={"qr": qr.pk, "status": qr.status},
        )
        return Response(PaymentQrSerializer(qr).data)

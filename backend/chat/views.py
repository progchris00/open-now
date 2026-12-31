"""L1: chat endpoints. Customers see the shop name, never the staff member."""

from __future__ import annotations

from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanOrder, IsAdmin, IsMerchant, IsRider
from audit.log import record
from catalog.models import Shop
from catalog.services import merchant_shop

from . import rider_chat, rider_inbox, services
from .models import Conversation, Message


class ChatErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


def refused(error: services.ChatError) -> Response:
    return Response({"code": error.code, "detail": str(error)}, status=error.status)


class ConversationSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")
    customer_name = serializers.SerializerMethodField()
    unread = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id",
            "shop_id",
            "shop_name",
            "customer_name",
            "order_id",
            "status",
            "last_message_at",
            "unread",
        ]

    def get_customer_name(self, conversation) -> str:
        account = getattr(conversation.customer, "account", None)
        return (account.name if account else "") or "Customer"

    def get_unread(self, conversation) -> int:
        side = self.context.get("side", Message.Side.CUSTOMER)
        return services.unread_for(conversation, side)


class MessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "side", "body", "created_at", "read_at", "sender_name"]

    def get_sender_name(self, message) -> str:
        if message.side == Message.Side.SHOP:
            return message.conversation.shop.name
        if message.side == Message.Side.SYSTEM:
            return "Openow"
        account = getattr(message.conversation.customer, "account", None)
        return (account.name if account else "") or "Customer"


class ThreadSerializer(serializers.Serializer):
    conversation = ConversationSerializer()
    messages = MessageSerializer(many=True)
    can_write = serializers.BooleanField()
    blocked = serializers.BooleanField()


class StartSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField()
    order_id = serializers.IntegerField(required=False, allow_null=True)


class BodySerializer(serializers.Serializer):
    body = serializers.CharField(max_length=1000)


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)


class StartView(APIView):
    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="listMyChats", responses={200: ConversationSerializer(many=True)}
    )
    def get(self, request):
        rows = Conversation.objects.filter(customer=request.user).select_related("shop")
        return Response(ConversationSerializer(rows, many=True).data)

    @extend_schema(
        operation_id="openChat",
        request=StartSerializer,
        responses={200: ConversationSerializer, 201: ConversationSerializer},
    )
    def post(self, request):
        from orders.models import Order

        body = StartSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        shop = get_object_or_404(Shop, pk=body.validated_data["shop_id"])
        order = None
        if body.validated_data.get("order_id"):
            order = get_object_or_404(
                Order,
                pk=body.validated_data["order_id"],
                customer=request.user,
                shop=shop,
            )
        try:
            conversation, created = services.open_conversation(
                request.user, shop, order
            )
        except services.ChatError as error:
            return refused(error)
        return Response(
            ConversationSerializer(conversation).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


def _mine(request, id: int) -> tuple[Conversation, str]:
    conversation = get_object_or_404(
        services.visible_to(request.user).select_related("shop", "order"), pk=id
    )
    return conversation, services.side_of(conversation, request.user)


class MessagesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="getChatMessages",
        parameters=[OpenApiParameter("after", int, required=False)],
        responses={200: ThreadSerializer},
    )
    def get(self, request, id: int):
        conversation, side = _mine(request, id)
        rows = conversation.messages.all()
        after = request.query_params.get("after", "")
        if after.isdigit():
            rows = rows.filter(pk__gt=int(after))
        return Response(
            ThreadSerializer(
                {
                    "conversation": conversation,
                    "messages": rows[:200],
                    "can_write": services.can_write(conversation),
                    "blocked": services.blocked(
                        conversation.shop, conversation.customer
                    ),
                },
                context={"side": side},
            ).data
        )

    @extend_schema(
        operation_id="sendChatMessage",
        request=BodySerializer,
        responses={
            201: MessageSerializer,
            403: ChatErrorSerializer,
            429: ChatErrorSerializer,
        },
    )
    def post(self, request, id: int):
        conversation, _ = _mine(request, id)
        body = BodySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            message = services.send(
                conversation, request.user, body.validated_data["body"]
            )
        except services.ChatError as error:
            return refused(error)
        return Response(MessageSerializer(message).data, status=status.HTTP_201_CREATED)


class ReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="markChatRead", request=None, responses={200: None})
    def post(self, request, id: int):
        conversation, _ = _mine(request, id)
        return Response({"read": services.mark_read(conversation, request.user)})


class ReportView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="reportChat", request=ReasonSerializer, responses={200: None}
    )
    def post(self, request, id: int):
        conversation, _ = _mine(request, id)
        body = ReasonSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        services.report(
            conversation, reason=body.validated_data["reason"], by=request.user
        )
        return Response({"reported": True})


class InboxView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantChatInbox",
        responses={200: ConversationSerializer(many=True)},
    )
    def get(self, request):
        rows = Conversation.objects.filter(
            shop=merchant_shop(request.user)
        ).select_related("shop", "customer__account")
        return Response(
            ConversationSerializer(rows[:100], many=True, context={"side": "shop"}).data
        )


class BlockView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="blockChatCustomer",
        request=ReasonSerializer,
        responses={200: None},
    )
    def post(self, request, id: int):
        conversation = get_object_or_404(
            Conversation, pk=id, shop=merchant_shop(request.user)
        )
        body = ReasonSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        services.block(
            conversation, reason=body.validated_data["reason"], by=request.user
        )
        return Response({"blocked": True})


class AdminMessagesView(APIView):
    """Only reported conversations or ones linked to a complaint; audited."""

    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminReadChat", responses={200: ThreadSerializer})
    def get(self, request, id: int):
        conversation = get_object_or_404(Conversation, pk=id)
        if not services.admin_may_read(conversation):
            return Response(status=status.HTTP_404_NOT_FOUND)
        record(who=request.user, what="chat.read_by_admin", target=conversation)
        return Response(
            ThreadSerializer(
                {
                    "conversation": conversation,
                    "messages": conversation.messages.all()[:500],
                    "can_write": False,
                    "blocked": services.blocked(
                        conversation.shop, conversation.customer
                    ),
                }
            ).data
        )


# UI44-2: the rider and the customer about one order.


class RiderMessageSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    side = serializers.ChoiceField(choices=["rider", "customer"])
    body = serializers.CharField()
    created_at = serializers.DateTimeField()
    read_at = serializers.DateTimeField(allow_null=True)


class RiderThreadSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()
    open = serializers.BooleanField()
    rider_name = serializers.CharField()
    shop_name = serializers.CharField()
    unread = serializers.IntegerField()
    messages = RiderMessageSerializer(many=True)


class RiderBodySerializer(serializers.Serializer):
    body = serializers.CharField(max_length=rider_chat.MAX_LENGTH)

    def validate_body(self, value: str) -> str:
        if not value.strip():
            raise serializers.ValidationError("Write a message.")
        return value


def _rider_thread(request, id: int, want: str):
    from orders.models import Order

    order = Order.objects.select_related("rider", "shop").filter(pk=id).first()
    if order is None:
        raise Http404
    side = rider_chat.side_of(order, request.user)
    if side != want or not rider_chat.visible(order):
        raise Http404
    return order, side


class _RiderChatBase(APIView):
    permission_classes = [IsAuthenticated]
    side = ""

    def _get(self, request, id: int):
        order, side = _rider_thread(request, id, self.side)
        rows = order.rider_messages.all()
        after = request.query_params.get("after", "")
        if after.isdigit():
            rows = rows.filter(pk__gt=int(after))
        return Response(
            RiderThreadSerializer(
                {
                    "order_id": order.pk,
                    "open": rider_chat.is_open(order),
                    "rider_name": order.rider.name if order.rider else "",
                    "shop_name": order.shop.name,
                    "unread": rider_chat.unread_for(order, side),
                    "messages": rows[:200],
                }
            ).data
        )

    def _post(self, request, id: int):
        order, side = _rider_thread(request, id, self.side)
        body = RiderBodySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            message = rider_chat.send(
                order, request.user, side, body.validated_data["body"]
            )
        except services.ChatError as error:
            return refused(error)
        return Response(
            RiderMessageSerializer(message).data, status=status.HTTP_201_CREATED
        )


THREAD_PARAMS = [OpenApiParameter("after", int, required=False)]
SEND_RESPONSES = {
    201: RiderMessageSerializer,
    400: OpenApiResponse(),
    409: ChatErrorSerializer,
    429: ChatErrorSerializer,
}


class RiderSideChatView(_RiderChatBase):
    side = "rider"

    @extend_schema(
        operation_id="riderOrderChat",
        parameters=THREAD_PARAMS,
        responses={200: RiderThreadSerializer},
    )
    def get(self, request, id: int):
        return self._get(request, id)

    @extend_schema(
        operation_id="riderOrderChatSend",
        request=RiderBodySerializer,
        responses=SEND_RESPONSES,
    )
    def post(self, request, id: int):
        return self._post(request, id)


class CustomerSideChatView(_RiderChatBase):
    side = "customer"

    @extend_schema(
        operation_id="customerRiderChat",
        parameters=THREAD_PARAMS,
        responses={200: RiderThreadSerializer},
    )
    def get(self, request, id: int):
        return self._get(request, id)

    @extend_schema(
        operation_id="customerRiderChatSend",
        request=RiderBodySerializer,
        responses=SEND_RESPONSES,
    )
    def post(self, request, id: int):
        return self._post(request, id)


class _RiderChatReadBase(APIView):
    permission_classes = [IsAuthenticated]
    side = ""

    def post(self, request, id: int):
        order, side = _rider_thread(request, id, self.side)
        rider_chat.mark_read(order, side)
        return Response(status=status.HTTP_204_NO_CONTENT)


class RiderSideReadView(_RiderChatReadBase):
    side = "rider"

    @extend_schema(
        operation_id="riderOrderChatRead", request=None, responses={204: None}
    )
    def post(self, request, id: int):
        return super().post(request, id)


class CustomerSideReadView(_RiderChatReadBase):
    side = "customer"

    @extend_schema(
        operation_id="customerRiderChatRead", request=None, responses={204: None}
    )
    def post(self, request, id: int):
        return super().post(request, id)


class RiderChatRowSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["support", "order"])
    order_id = serializers.IntegerField(allow_null=True)
    title = serializers.CharField()
    subtitle = serializers.CharField()
    last_message = serializers.CharField(allow_blank=True)
    last_from_me = serializers.BooleanField()
    last_at = serializers.DateTimeField(allow_null=True)
    unread = serializers.IntegerField()
    open = serializers.BooleanField()


class RiderChatsView(APIView):
    """UI77: the rider's inbox (support first, then order chats)."""

    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderChats", responses={200: RiderChatRowSerializer(many=True)}
    )
    def get(self, request):
        from riders.models import Rider

        rider = Rider.objects.filter(user=request.user).first()
        if rider is None:
            raise Http404
        rows = rider_inbox.rows_for(rider)
        return Response(RiderChatRowSerializer(rows, many=True).data)

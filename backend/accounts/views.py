"""Sign-in endpoints (S1-10.1).

The views parse the request and start or end the session; the rules live in
accounts.services. The code and verify routes are public and never echo a
phone number or a code back.
"""

from django.contrib.auth import login, logout
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from settings_store.cache import get_setting

from .permissions import account_of
from .phone import InvalidMobile
from .serializers import (
    AccountSerializer,
    CodeRequestSerializer,
    CodeSentSerializer,
    SignInErrorSerializer,
    VerifySerializer,
)
from .services import SignInError, request_code, verify_code

STATUS_FOR = {
    "resend_too_soon": status.HTTP_429_TOO_MANY_REQUESTS,
    "too_many_attempts": status.HTTP_429_TOO_MANY_REQUESTS,
    "invalid_code": status.HTTP_400_BAD_REQUEST,
    "account_disabled": status.HTTP_403_FORBIDDEN,
}
REFUSED = {
    code: OpenApiResponse(response=SignInErrorSerializer) for code in (400, 403, 429)
}


def refused(error: SignInError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=STATUS_FOR[error.code]
    )


def invalid_mobile(error: InvalidMobile) -> Response:
    return Response(
        {"code": "invalid_mobile", "detail": str(error)},
        status=status.HTTP_400_BAD_REQUEST,
    )


class RequestCodeView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="requestSignInCode",
        request=CodeRequestSerializer,
        responses={202: CodeSentSerializer, **REFUSED},
    )
    def post(self, request):
        body = CodeRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            sent = request_code(body.validated_data["mobile"])
        except InvalidMobile as error:
            return invalid_mobile(error)
        except SignInError as error:
            return refused(error)
        return Response(CodeSentSerializer(sent).data, status=status.HTTP_202_ACCEPTED)


class VerifyCodeView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="verifySignInCode",
        request=VerifySerializer,
        responses={200: AccountSerializer, **REFUSED},
    )
    def post(self, request):
        body = VerifySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            account = verify_code(
                body.validated_data["mobile"], body.validated_data["code"]
            )
        except InvalidMobile as error:
            return invalid_mobile(error)
        except SignInError as error:
            return refused(error)
        login(
            request, account.user, backend="django.contrib.auth.backends.ModelBackend"
        )
        request.session.set_expiry(int(get_setting("session_days")) * 24 * 60 * 60)
        return Response(AccountSerializer(account).data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="signOut", request=None, responses={204: None})
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MeView(APIView):
    """Who is signed in. Also sets the CSRF cookie the web app sends back."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="getMe",
        responses={
            200: AccountSerializer,
            403: OpenApiResponse(description="Not signed in"),
        },
    )
    def get(self, request):
        account = account_of(request.user)
        if account is None:
            return Response(status=status.HTTP_403_FORBIDDEN)
        return Response(AccountSerializer(account).data)

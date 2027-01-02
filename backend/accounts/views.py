"""Sign-in endpoints (S1-10.1).

The views parse the request and start or end the session; the rules live in
accounts.services. The code and verify routes are public and never echo a
phone number or a code back.
"""

from django.contrib.auth import login, logout
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from core.turnstile import TURNSTILE_PARAMETER, requires_turnstile
from settings_store.cache import get_setting

from .admin_auth import REFUSED as ADMIN_REFUSED
from .admin_auth import AdminSignInError, start_login
from .admin_auth import verify_code as verify_admin_code
from .management.commands.reset_admin_mfa import end_sessions
from .models import Account
from .permissions import account_of
from .phone import InvalidMobile, normalize_mobile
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
    body = {"code": error.code, "detail": str(error)}
    if error.code == "account_disabled":
        body["reason"] = error.reason
        body["support_token"] = error.support_token
    if error.code == "resend_too_soon":
        body["retry_in_seconds"] = error.retry_in  # UI70
    return Response(body, status=STATUS_FOR[error.code])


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
        parameters=[TURNSTILE_PARAMETER],
        request=CodeRequestSerializer,
        responses={202: CodeSentSerializer, **REFUSED},
    )
    @requires_turnstile()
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
        return Response(AccountSerializer(account, context={"request": request}).data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="signOut", request=None, responses={204: None})
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class NameSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=80)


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
        return Response(AccountSerializer(account, context={"request": request}).data)

    @extend_schema(
        operation_id="updateMe",
        request=NameSerializer,
        responses={200: AccountSerializer},
    )
    def patch(self, request):
        """C7: the person's name (2-80 characters)."""
        account = account_of(request.user)
        if account is None:
            return Response(status=status.HTTP_403_FORBIDDEN)
        body = NameSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        before = account.name
        account.name = body.validated_data["name"]
        account.save(update_fields=["name"])
        if before != account.name:
            # UI8-2: who renamed whom, before -> after.
            from audit.log import record

            record(
                who=request.user,
                what="account.name_changed",
                target=account,
                before={"name": before},
                after={"name": account.name},
            )
        return Response(AccountSerializer(account, context={"request": request}).data)


class AdminLoginSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=32)
    password = serializers.CharField(max_length=200, trim_whitespace=False)


class AdminLoginStepSerializer(serializers.Serializer):
    next = serializers.ChoiceField(choices=["code", "enrol"])
    secret = serializers.CharField(required=False)
    otpauth_url = serializers.CharField(required=False)


class AdminCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=10)


class RecoveryCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=20)


class AdminSignedInSerializer(AccountSerializer):
    """A2: after enrolment the ten recovery codes, shown once; always how
    many recovery codes are left."""

    recovery_codes = serializers.ListField(
        child=serializers.CharField(), required=False
    )
    recovery_codes_left = serializers.IntegerField(required=False)

    class Meta(AccountSerializer.Meta):
        fields = [
            *AccountSerializer.Meta.fields,
            "recovery_codes",
            "recovery_codes_left",
        ]


def signed_in(request, account) -> Response:
    from .admin_recovery import codes_left

    request.session.set_expiry(int(get_setting("session_days")) * 24 * 60 * 60)
    data = AccountSerializer(account, context={"request": request}).data
    data["recovery_codes_left"] = codes_left(account.user)
    codes = getattr(account, "new_recovery_codes", None)
    if codes:
        data["recovery_codes"] = codes
    return Response(data)


def admin_refused(error: AdminSignInError) -> Response:
    code = (
        status.HTTP_429_TOO_MANY_REQUESTS
        if error.code == "blocked"
        else status.HTTP_400_BAD_REQUEST
    )
    return Response({"code": error.code, "detail": str(error)}, status=code)


class AdminLoginView(APIView):
    """S2-01.1 step 1: the admin's number and password."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="adminLogin",
        request=AdminLoginSerializer,
        responses={200: AdminLoginStepSerializer, **REFUSED},
    )
    def post(self, request):
        body = AdminLoginSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            mobile = normalize_mobile(body.validated_data["mobile"])
            step = start_login(request, mobile, body.validated_data["password"])
        except InvalidMobile:
            return Response(
                {"code": "refused", "detail": ADMIN_REFUSED},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except AdminSignInError as error:
            return admin_refused(error)
        data = {"next": step.next}
        if step.next == "enrol":
            data |= {"secret": step.secret, "otpauth_url": step.otpauth_url}
        return Response(data)


class AdminVerifyView(APIView):
    """S2-01.1 step 2: the authenticator code signs the admin in."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="adminVerifyCode",
        request=AdminCodeSerializer,
        responses={200: AdminSignedInSerializer, **REFUSED},
    )
    def post(self, request):
        body = AdminCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            account = verify_admin_code(request, body.validated_data["code"])
        except AdminSignInError as error:
            return admin_refused(error)
        return signed_in(request, account)


class AdminRecoveryView(APIView):
    """A2: a one-time recovery code in place of the authenticator code."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="adminRecoveryCode",
        request=RecoveryCodeSerializer,
        responses={200: AdminSignedInSerializer, **REFUSED},
    )
    def post(self, request):
        from .admin_recovery import sign_in_with_recovery

        body = RecoveryCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            account = sign_in_with_recovery(request, body.validated_data["code"])
        except AdminSignInError as error:
            return admin_refused(error)
        return signed_in(request, account)


class SignInLineSerializer(serializers.Serializer):
    when = serializers.DateTimeField()
    how = serializers.CharField()


class SecuritySerializer(serializers.Serializer):
    recovery_codes_left = serializers.IntegerField()
    authenticator_since = serializers.DateTimeField(allow_null=True)
    recent_sign_ins = SignInLineSerializer(many=True)


class NewCodesSerializer(serializers.Serializer):
    recovery_codes = serializers.ListField(child=serializers.CharField())


class NewAuthenticatorSerializer(serializers.Serializer):
    secret = serializers.CharField()
    otpauth_url = serializers.CharField()


class AdminSecurityView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminSecurity", responses={200: SecuritySerializer})
    def get(self, request):
        from .admin_recovery import security_summary

        return Response(SecuritySerializer(security_summary(request.user)).data)


class AdminRegenerateCodesView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRegenerateRecoveryCodes",
        request=AdminCodeSerializer,
        responses={200: NewCodesSerializer, **REFUSED},
    )
    def post(self, request):
        from .admin_recovery import regenerate

        body = AdminCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            codes = regenerate(request.user, body.validated_data["code"])
        except AdminSignInError as error:
            return admin_refused(error)
        return Response({"recovery_codes": codes})


class AdminNewAuthenticatorView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminStartNewAuthenticator",
        request=AdminCodeSerializer,
        responses={200: NewAuthenticatorSerializer, **REFUSED},
    )
    def post(self, request):
        from .admin_recovery import start_new_authenticator

        body = AdminCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            secret, url = start_new_authenticator(
                request.user, body.validated_data["code"]
            )
        except AdminSignInError as error:
            return admin_refused(error)
        return Response({"secret": secret, "otpauth_url": url})


class AdminConfirmAuthenticatorView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminConfirmNewAuthenticator",
        request=AdminCodeSerializer,
        responses={200: SecuritySerializer, **REFUSED},
    )
    def post(self, request):
        from .admin_recovery import confirm_new_authenticator, security_summary

        body = AdminCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            confirm_new_authenticator(request.user, body.validated_data["code"])
        except AdminSignInError as error:
            return admin_refused(error)
        return Response(SecuritySerializer(security_summary(request.user)).data)


class SessionLineSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    device = serializers.CharField()
    ip = serializers.CharField()
    started = serializers.DateTimeField()
    last_seen = serializers.DateTimeField()
    current = serializers.BooleanField()


class AttemptLineSerializer(serializers.Serializer):
    when = serializers.DateTimeField()
    ok = serializers.BooleanField()
    reason = serializers.CharField()
    device = serializers.CharField()
    ip = serializers.CharField()


class EndedSerializer(serializers.Serializer):
    ended = serializers.IntegerField()


class PasswordChangeSerializer(serializers.Serializer):
    current = serializers.CharField(max_length=200, trim_whitespace=False)
    new = serializers.CharField(max_length=200, trim_whitespace=False)
    code = serializers.CharField(max_length=10)


class AdminSessionsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSessions", responses={200: SessionLineSerializer(many=True)}
    )
    def get(self, request):
        from .admin_sessions import sessions_of

        return Response(SessionLineSerializer(sessions_of(request), many=True).data)


class AdminEndSessionView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminEndSession", request=None, responses={204: None, **REFUSED}
    )
    def post(self, request, id: int):
        from .admin_sessions import end_session

        try:
            found = end_session(request, id)
        except AdminSignInError as error:
            return admin_refused(error)
        return Response(status=204 if found else 404)


class AdminEndOtherSessionsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminEndOtherSessions",
        request=None,
        responses={200: EndedSerializer},
    )
    def post(self, request):
        from .admin_sessions import end_others

        return Response({"ended": end_others(request)})


class AdminSignInHistoryView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSignInHistory",
        parameters=[
            OpenApiParameter("failed", str, OpenApiParameter.QUERY, required=False)
        ],
        responses={200: AttemptLineSerializer(many=True)},
    )
    def get(self, request):
        from .admin_sessions import history

        failed = request.query_params.get("failed") in ("1", "true")
        return Response(
            AttemptLineSerializer(
                history(request.user, failed_only=failed), many=True
            ).data
        )


class AdminPasswordView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminChangePassword",
        request=PasswordChangeSerializer,
        responses={200: None, **REFUSED},
    )
    def post(self, request):
        from .admin_sessions import change_password

        body = PasswordChangeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            change_password(request, **body.validated_data)
        except AdminSignInError as error:
            return admin_refused(error)
        return Response({"changed": True})


class AlertsSerializer(serializers.Serializer):
    new_device = serializers.BooleanField()
    failed_tries = serializers.BooleanField()
    # UI36-8: owners and Full admins only; optional for older screens.
    weekly_summary = serializers.BooleanField(required=False)


class TeamMemberSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    is_owner = serializers.BooleanField()
    admin_access = serializers.CharField()
    name = serializers.CharField()
    mobile = serializers.CharField()
    status = serializers.CharField()
    authenticator_on = serializers.BooleanField()
    last_sign_in = serializers.DateTimeField(allow_null=True)
    you = serializers.BooleanField()
    # UI34-2: False until they've used their setup link.
    set_up = serializers.BooleanField()
    # UI36-4: when their open setup link stops working (None if none).
    link_expires_at = serializers.DateTimeField(allow_null=True)


class AdminInviteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    mobile = serializers.CharField(max_length=20)
    access = serializers.ChoiceField(
        choices=[
            "full",
            "support",
            "finance",
            "operations",
            "onboarding",
            "trust",
            "viewer",
        ],
        default="viewer",
    )


class AdminSetupLinkSerializer(serializers.Serializer):
    # UI35: where the link went. The link itself only goes to that phone.
    sent_to = serializers.CharField()


class AdminInvitedSerializer(serializers.Serializer):
    member = TeamMemberSerializer()
    sent_to = serializers.CharField()


class AdminAlertsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminAlerts", responses={200: AlertsSerializer})
    def get(self, request):
        from .admin_alerts import alerts_for

        return Response(alerts_for(request.user))

    @extend_schema(
        operation_id="adminSetAlerts",
        request=AlertsSerializer,
        responses={200: AlertsSerializer},
    )
    def put(self, request):
        from .admin_alerts import save_alerts

        body = AlertsSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        return Response(save_alerts(request.user, body.validated_data))


class AdminTeamView(APIView):
    """UI8-8: everyone with admin access, read-only."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminTeam",
        parameters=[
            OpenApiParameter(
                name="all",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="1: include switched-off admins.",
            )
        ],
        responses={200: TeamMemberSerializer(many=True)},
    )
    def get(self, request):
        from django.db.models import Max

        from .models import AdminAuthenticator, AdminSignInAttempt

        # UI32-2: active admins; ?all=1 adds switched-off ones (e.g. test
        # accounts e2e_cleanup keeps because the audit log mentions them).
        admins = Account.objects.filter(role=Account.Role.ADMIN)
        if request.query_params.get("all") != "1":
            admins = admins.filter(status=Account.Status.ACTIVE)
        admins = list(admins.order_by("name", "mobile"))
        on = set(
            AdminAuthenticator.objects.filter(
                user_id__in=[a.user_id for a in admins], confirmed_at__isnull=False
            ).values_list("user_id", flat=True)
        )
        last = dict(
            AdminSignInAttempt.objects.filter(
                mobile__in=[a.mobile for a in admins], ok=True
            )
            .values("mobile")
            .annotate(at=Max("when"))
            .values_list("mobile", "at")
        )
        from .admin_invites import link_expires

        expiring = link_expires(a.pk for a in admins)
        rows = [
            {
                "id": a.pk,
                "is_owner": a.is_owner,
                "admin_access": a.admin_access,
                "name": a.name or "",
                "mobile": a.mobile,
                "status": a.status,
                "authenticator_on": a.user_id in on,
                "last_sign_in": last.get(a.mobile),
                "you": a.user_id == request.user.pk,
                "set_up": a.user.has_usable_password(),
                "link_expires_at": expiring.get(a.pk),
            }
            for a in admins
        ]
        return Response(TeamMemberSerializer(rows, many=True).data)

    @extend_schema(
        operation_id="adminInvite",
        request=AdminInviteSerializer,
        responses={201: AdminInvitedSerializer, **REFUSED},
    )
    def post(self, request):
        """UI34-2: a Full admin adds an admin; they get a setup link by text."""
        from django.contrib.auth import get_user_model
        from django.db import transaction

        from audit.log import record

        from .admin_alerts import admin_invited
        from .admin_invites import INVITES_PER_HOUR, new_link, over_limit

        body = AdminInviteSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            number = normalize_mobile(body.validated_data["mobile"])
        except InvalidMobile as error:
            return Response(
                {"code": "bad_mobile", "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if over_limit(f"admin-invite:{request.user.pk}", INVITES_PER_HOUR, 3600):
            return Response(
                {
                    "code": "too_many",
                    "detail": "Too many new admins at once. Try again in an hour.",
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        User = get_user_model()  # noqa: N806
        if (
            Account.objects.filter(mobile=number).exists()
            or User.objects.filter(username=number).exists()
        ):
            return Response(
                {
                    "code": "number_taken",
                    "detail": "That number already has an Openow account. "
                    "Admins use a separate number.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        access = body.validated_data["access"]
        with transaction.atomic():
            user = User.objects.create_user(username=number)
            user.set_unusable_password()
            user.save(update_fields=["password"])
            account = Account.objects.create(
                user=user,
                mobile=number,
                name=body.validated_data["name"].strip(),
                role=Account.Role.ADMIN,
                admin_access=access,
            )
            url = new_link(account, request.user)
            record(
                who=request.user,
                what="admin.invited",
                target=account,
                before={},
                after={"admin_access": access},
            )
        admin_invited(number, url, access)
        return Response(
            {"member": member_row(account, request), "sent_to": number},
            status=status.HTTP_201_CREATED,
        )


def member_row(a: Account, request) -> dict:
    """One Admin team row (UI34-2), for answers about a single admin."""
    from .admin_invites import link_expires
    from .models import AdminAuthenticator, AdminSignInAttempt

    last = (
        AdminSignInAttempt.objects.filter(mobile=a.mobile, ok=True)
        .order_by("-when")
        .values_list("when", flat=True)
        .first()
    )
    return TeamMemberSerializer(
        {
            "id": a.pk,
            "is_owner": a.is_owner,
            "admin_access": a.admin_access,
            "name": a.name or "",
            "mobile": a.mobile,
            "status": a.status,
            "authenticator_on": AdminAuthenticator.objects.filter(
                user_id=a.user_id, confirmed_at__isnull=False
            ).exists(),
            "last_sign_in": last,
            "you": a.user_id == request.user.pk,
            "set_up": a.user.has_usable_password(),
            "link_expires_at": link_expires([a.pk]).get(a.pk),
        }
    ).data


class AdminResendInviteView(APIView):
    """UI34-2: a new setup link for an admin who hasn't set up yet; the old
    link stops working."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminResendInvite",
        request=None,
        responses={200: AdminSetupLinkSerializer, **REFUSED},
    )
    def post(self, request, id: int):
        from django.shortcuts import get_object_or_404

        from audit.log import record

        from .admin_alerts import admin_invited
        from .admin_invites import INVITES_PER_HOUR, new_link, over_limit

        target = get_object_or_404(
            Account.objects.select_related("user"), pk=id, role=Account.Role.ADMIN
        )
        if target.user.has_usable_password():
            return Response(
                {
                    "code": "already_set_up",
                    "detail": "They have already set a password.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if over_limit(f"admin-invite:{request.user.pk}", INVITES_PER_HOUR, 3600):
            return Response(
                {
                    "code": "too_many",
                    "detail": "Too many links at once. Try again in an hour.",
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        url = new_link(target, request.user)
        record(who=request.user, what="admin.invite_resent", target=target)
        admin_invited(target.mobile, url, target.admin_access)
        return Response({"sent_to": target.mobile})


class AdminStatusSerializer(serializers.Serializer):
    active = serializers.BooleanField()


class AdminStatusView(APIView):
    """UI34-2: a Full admin switches another admin off (no sign-in, every
    session ended) or back on. Never yourself; never the last active Full."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSetStatus",
        request=AdminStatusSerializer,
        responses={200: TeamMemberSerializer, **REFUSED},
    )
    def post(self, request, id: int):
        from django.db import transaction
        from django.shortcuts import get_object_or_404

        from audit.log import record

        from .admin_alerts import admin_switched
        from .models import AdminSession

        body = AdminStatusSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        active = body.validated_data["active"]
        with transaction.atomic():
            target = get_object_or_404(
                Account.objects.select_for_update().select_related("user"),
                pk=id,
                role=Account.Role.ADMIN,
            )
            if target.user_id == request.user.pk:
                return Response(
                    {"code": "self", "detail": "Ask another Full admin to do this."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            was = target.status == Account.Status.ACTIVE
            if was == active:
                return Response(member_row(target, request))
            if not active and target.admin_access == "full":
                fulls = list(
                    Account.objects.select_for_update()
                    .filter(
                        role=Account.Role.ADMIN,
                        admin_access="full",
                        status=Account.Status.ACTIVE,
                    )
                    .values_list("pk", flat=True)
                )
                if fulls == [target.pk]:
                    return Response(
                        {
                            "code": "last_full",
                            "detail": "At least one admin must keep Full access.",
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            target.status = Account.Status.ACTIVE if active else Account.Status.DISABLED
            target.save(update_fields=["status"])
            target.user.is_active = active
            target.user.save(update_fields=["is_active"])
            if not active:
                end_sessions(target.user_id)
                AdminSession.objects.filter(user_id=target.user_id).delete()
            record(
                who=request.user,
                what="admin.switched_on" if active else "admin.switched_off",
                target=target,
                before={"status": "active" if was else "disabled"},
                after={"status": target.status},
            )
        admin_switched(target.mobile, active)
        if active and not target.user.has_usable_password():
            # UI36-4: back on before setting up: a fresh link, by text.
            from .admin_alerts import admin_invited
            from .admin_invites import new_link

            admin_invited(
                target.mobile, new_link(target, request.user), target.admin_access
            )
        return Response(member_row(target, request))


def _setup_limited(request) -> Response | None:
    """UI34-2 / UI35: every public setup step shares 10 tries per address
    per 15 minutes."""
    from .admin_invites import SETUP_TRIES, SETUP_WINDOW, over_limit

    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    ip = forwarded.split(",")[0].strip() or request.META.get("REMOTE_ADDR", "")
    if over_limit(f"admin-setup:{ip}", SETUP_TRIES, SETUP_WINDOW):
        return Response(
            {
                "code": "too_many",
                "detail": "Too many tries. Wait 15 minutes and try again.",
            },
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )
    return None


def _setup_refused(error) -> Response:
    return Response(
        {"code": error.code, "detail": error.message},
        status=status.HTTP_400_BAD_REQUEST,
    )


class AdminSetupTokenSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)


class AdminSetupStartSerializer(serializers.Serializer):
    name = serializers.CharField()
    role = serializers.CharField()
    role_label = serializers.CharField()
    step = serializers.ChoiceField(choices=["authenticator", "password"])
    secret = serializers.CharField(required=False)
    otpauth_url = serializers.CharField(required=False)


class AdminSetupStartView(APIView):
    """UI35 step 1: check the link; who it's for and the authenticator to add."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="adminSetupStart",
        request=AdminSetupTokenSerializer,
        responses={200: AdminSetupStartSerializer, **REFUSED},
    )
    def post(self, request):
        from .admin_invites import SetupError, start

        if limited := _setup_limited(request):
            return limited
        body = AdminSetupTokenSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            return Response(start(body.validated_data["token"]))
        except SetupError as error:
            return _setup_refused(error)


class AdminSetupCodeSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)
    code = serializers.CharField(max_length=12)


class AdminSetupAuthenticatorView(APIView):
    """UI35 step 1, done: a code from the app confirms the authenticator."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="adminSetupAuthenticator",
        request=AdminSetupCodeSerializer,
        responses={200: None, **REFUSED},
    )
    def post(self, request):
        from .admin_invites import SetupError, confirm_app

        if limited := _setup_limited(request):
            return limited
        body = AdminSetupCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            confirm_app(body.validated_data["token"], body.validated_data["code"])
        except SetupError as error:
            return _setup_refused(error)
        return Response({"ok": True})


class AdminSetupSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)
    password = serializers.CharField(max_length=200)


class AdminSetupDoneSerializer(serializers.Serializer):
    recovery_codes = serializers.ListField(child=serializers.CharField())


class AdminSetupView(APIView):
    """UI34-2 / UI35 step 2: the password. Then they're signed in with
    two-step done, and get their recovery codes once."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="adminSetup",
        request=AdminSetupSerializer,
        responses={200: AdminSetupDoneSerializer, **REFUSED},
    )
    def post(self, request):
        from audit.log import record

        from .admin_auth import PENDING, VERIFIED
        from .admin_invites import SetupError, use_link
        from .admin_recovery import new_codes
        from .admin_sessions import started

        if limited := _setup_limited(request):
            return limited
        body = AdminSetupSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            account = use_link(
                body.validated_data["token"], body.validated_data["password"]
            )
        except SetupError as error:
            return _setup_refused(error)
        user = account.user
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        request.session.pop(PENDING, None)
        request.session[VERIFIED] = user.pk
        started(request, user)
        codes = new_codes(user)
        record(who=user, what="admin.signed_in", target=account, after={"how": "setup"})
        return Response({"recovery_codes": codes})


class AdminAccessSerializer(serializers.Serializer):
    access = serializers.ChoiceField(
        choices=[
            "full",
            "support",
            "finance",
            "operations",
            "onboarding",
            "trust",
            "viewer",
        ]
    )


class AdminRoleSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()
    summary = serializers.CharField()
    caps = serializers.ListField(child=serializers.CharField())


class AdminRolesView(APIView):
    """UI33-1: the roles and what each may change, for the role menu."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRoles", responses={200: AdminRoleSerializer(many=True)}
    )
    def get(self, request):
        from .roles import ROLE_CAPS, ROLE_INFO

        return Response(
            [
                {
                    "key": key,
                    "label": label,
                    "summary": summary,
                    "caps": sorted(ROLE_CAPS[key]),
                }
                for key, label, summary in ROLE_INFO
            ]
        )


class AdminAccessView(APIView):
    """UI31-7 / UI33-1: a Full admin sets another admin's role. Never your
    own, never the last active Full admin; audited and texted. IsAdmin
    already limits this to the team capability (Full)."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSetAccess",
        request=AdminAccessSerializer,
        responses={200: TeamMemberSerializer, **REFUSED},
    )
    def post(self, request, id: int):
        from django.db import transaction
        from django.shortcuts import get_object_or_404

        from audit.log import record

        from .admin_alerts import access_changed
        from .permissions import admin_access

        if admin_access(request.user) != "full":
            return Response(
                {
                    "code": "role_cannot",
                    "detail": "Only a Full admin can change roles.",
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        body = AdminAccessSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        new = body.validated_data["access"]
        with transaction.atomic():
            target = get_object_or_404(
                Account.objects.select_for_update(), pk=id, role=Account.Role.ADMIN
            )
            if target.user_id == request.user.pk:
                return Response(
                    {
                        "code": "self",
                        "detail": "Ask another Full admin to change your role.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            old = target.admin_access
            if old == new:
                return Response(self._row(target, request))
            if old == "full":
                # UI32-2: only active admins can act, so only they count.
                fulls = list(
                    Account.objects.select_for_update()
                    .filter(
                        role=Account.Role.ADMIN,
                        admin_access="full",
                        status=Account.Status.ACTIVE,
                    )
                    .values_list("pk", flat=True)
                )
                if target.status == Account.Status.ACTIVE and fulls == [target.pk]:
                    return Response(
                        {
                            "code": "last_full",
                            "detail": "At least one admin must keep Full access.",
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            target.admin_access = new
            target.save(update_fields=["admin_access"])
            record(
                who=request.user,
                what="admin.access_changed",
                target=target.user,
                before={"admin_access": old},
                after={"admin_access": new},
            )
        access_changed(target.mobile, new)
        return Response(self._row(target, request))

    @staticmethod
    def _row(a, request):
        return TeamMemberSerializer(
            {
                "id": a.pk,
                "is_owner": a.is_owner,
                "admin_access": a.admin_access,
                "name": a.name or "",
                "mobile": a.mobile,
                "status": a.status,
                "authenticator_on": False,
                "last_sign_in": None,
                "you": a.user_id == request.user.pk,
                "set_up": a.user.has_usable_password(),
            }
        ).data


class OwnerResetSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=3, max_length=300)
    confirm = serializers.CharField(max_length=10)
    code = serializers.CharField(max_length=10)


class AdminOwnerResetView(APIView):
    """UI10-7: an owner resets another admin's authenticator."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminOwnerResetAuthenticator",
        request=OwnerResetSerializer,
        responses={200: None, **REFUSED},
    )
    def post(self, request, id: int):
        from django.shortcuts import get_object_or_404

        from audit.log import record

        from .admin_alerts import authenticator_reset
        from .management.commands.reset_admin_mfa import end_sessions
        from .models import AdminAuthenticator, AdminRecoveryCode, AdminSession
        from .totp import matching_step

        me = account_of(request.user)
        if me is None or not me.is_owner:
            return Response(
                {
                    "code": "owner_only",
                    "detail": "Only an owner can reset another admin.",
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        target = get_object_or_404(
            Account.objects.select_related("user"), pk=id, role=Account.Role.ADMIN
        )
        body = OwnerResetSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        if target.pk == me.pk:
            return Response(
                {
                    "code": "self",
                    "detail": "Use the Two-step sign-in tab for your own app.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if body.validated_data["confirm"] != "RESET":
            return Response(
                {"code": "confirm", "detail": "Type RESET to confirm."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        mine = AdminAuthenticator.objects.filter(
            user=request.user, confirmed_at__isnull=False
        ).first()
        step = (
            matching_step(
                mine.secret, body.validated_data["code"], after=mine.last_step
            )
            if mine
            else None
        )
        if step is None:
            return Response(
                {"code": "bad_code", "detail": "That authenticator code is not right."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        mine.last_step = step
        mine.save(update_fields=["last_step"])
        AdminAuthenticator.objects.filter(user=target.user).delete()
        AdminRecoveryCode.objects.filter(user=target.user).delete()
        ended = end_sessions(target.user.pk)
        AdminSession.objects.filter(user=target.user).delete()
        record(
            who=request.user,
            what="admin.mfa_reset_by_owner",
            target=target,
            after={"reason": body.validated_data["reason"], "sessions_ended": ended},
        )
        authenticator_reset(target.mobile)
        return Response({"reset": True})


class AdminStepUpSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=40)


class AdminStepUpView(APIView):
    """UI36-1: the authenticator code (or a recovery code) again, before a
    risky action. Opens a 10-minute window."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminStepUp",
        request=AdminStepUpSerializer,
        responses={200: None, **REFUSED},
    )
    def post(self, request):
        from .admin_step_up import step_up

        body = AdminStepUpSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            step_up(request, body.validated_data["code"])
        except AdminSignInError as error:
            return admin_refused(error)
        return Response({"ok": True})

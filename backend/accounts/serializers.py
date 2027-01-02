from rest_framework import serializers

from .models import Account


class CodeRequestSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=32)


class CodeSentSerializer(serializers.Serializer):
    expires_in_seconds = serializers.IntegerField()
    resend_in_seconds = serializers.IntegerField()


class VerifySerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=32)
    code = serializers.RegexField(r"^\d{6}$")


class AccountSerializer(serializers.ModelSerializer):
    # S2-01.2: whether this session passed the admin password + code step.
    mfa_verified = serializers.SerializerMethodField()
    shop_role = serializers.SerializerMethodField()
    admin_access = serializers.SerializerMethodField()
    admin_caps = serializers.SerializerMethodField()
    admin_idle_minutes = serializers.SerializerMethodField()
    # UI58: why the account is paused (or disabled); empty when active.
    status_reason = serializers.SerializerMethodField()

    class Meta:
        model = Account
        fields = [
            "role",
            "mobile",
            "name",
            "status",
            "status_reason",
            "mfa_verified",
            "shop_role",
            "admin_access",
            "admin_caps",
            "admin_idle_minutes",
        ]

    def get_status_reason(self, account) -> str:
        if account.status == Account.Status.ACTIVE:
            return ""
        return account.disabled_reason

    def get_admin_access(self, account) -> str | None:
        """UI31-7: full | support for admins, else None."""
        return account.admin_access if account.role == Account.Role.ADMIN else None

    def get_admin_caps(self, account) -> list[str] | None:
        """UI33-1: what this admin may change (accounts/roles.py)."""
        if account.role != Account.Role.ADMIN:
            return None
        from .roles import caps_of

        return sorted(caps_of(account.admin_access))

    def get_admin_idle_minutes(self, account) -> int | None:
        """UI36-2: minutes without activity before an admin is signed out."""
        if account.role != Account.Role.ADMIN:
            return None
        from .admin_idle import idle_minutes

        return idle_minutes()

    def get_shop_role(self, account) -> str | None:
        """A6: owner | manager | staff at the shop they work at, else None."""
        from catalog.services import shop_role

        return shop_role(account.user)

    def get_mfa_verified(self, account) -> bool:
        from .admin_auth import is_verified

        request = self.context.get("request")
        return (
            account.role == Account.Role.ADMIN
            and request is not None
            and is_verified(request)
        )


class SignInErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()
    # UI56: only with account_disabled.
    reason = serializers.CharField(required=False)
    # UI57: only with account_disabled; opens customer service.
    support_token = serializers.CharField(required=False)

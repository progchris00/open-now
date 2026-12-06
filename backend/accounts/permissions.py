"""Role permission classes (S1-11.1).

Every route names the role it serves. A role class admits only signed-in
users whose account has that role and is active; an admin route uses IsAdmin,
which also admits Django staff (people managing the pilot in /admin).
"""

from __future__ import annotations

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission

from .models import Account


def account_of(user) -> Account | None:
    if not getattr(user, "is_authenticated", False):
        return None
    try:
        return user.account
    except Account.DoesNotExist:
        return None


def role_of(user) -> str | None:
    account = account_of(user)
    return account.role if account is not None else None


class _HasRole(BasePermission):
    role: str

    def has_permission(self, request, view) -> bool:
        account = account_of(request.user)
        return (
            account is not None
            and account.role == self.role
            and account.status == Account.Status.ACTIVE
        )


class IsCustomer(_HasRole):
    role = Account.Role.CUSTOMER


class IsMerchant(_HasRole):
    """Merchants, and (A6) anyone working at a shop as manager or staff."""

    role = Account.Role.MERCHANT

    def has_permission(self, request, view) -> bool:
        if super().has_permission(request, view):
            return True
        account = account_of(request.user)
        if account is None or account.status != Account.Status.ACTIVE:
            return False
        from catalog.models import ShopMember

        return ShopMember.objects.filter(user=request.user, active=True).exists()


class IsRider(_HasRole):
    role = Account.Role.RIDER


class IsAdmin(_HasRole):
    """An admin who signed in with a password and an authenticator code
    (S2-01.1); a phone-code session gets 403 mfa_required."""

    role = Account.Role.ADMIN

    def has_permission(self, request, view) -> bool:
        is_admin = getattr(request.user, "is_staff", False) or super().has_permission(
            request, view
        )
        if not is_admin:
            return False
        from .admin_auth import is_verified

        if not is_verified(request):
            raise PermissionDenied(
                {
                    "code": "mfa_required",
                    "detail": "Sign in with your password and authenticator code.",
                }
            )
        return True


class CanOrder(BasePermission):
    """Who may shop as a customer (X1): any active customer, merchant or rider.
    Admins may not; they use a separate customer account."""

    message = "Admin accounts can't place orders."
    ROLES = (Account.Role.CUSTOMER, Account.Role.MERCHANT, Account.Role.RIDER)

    def has_permission(self, request, view) -> bool:
        account = account_of(request.user)
        return (
            account is not None
            and account.role in self.ROLES
            and account.status == Account.Status.ACTIVE
        )

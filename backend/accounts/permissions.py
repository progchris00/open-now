"""Role permission classes (S1-11.1).

Every route names the role it serves. A role class admits only signed-in
users whose account has that role and is active; an admin route uses IsAdmin,
which also admits Django staff (people managing the pilot in /admin).
"""

from __future__ import annotations

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS, BasePermission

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


def admin_access(user) -> str:
    """The admin's role (accounts/roles.py). Django staff with no admin
    account count as full."""
    account = account_of(user)
    if account is None or account.role != Account.Role.ADMIN:
        return "full"
    return account.admin_access or "full"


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
        from .roles import LABELS, may

        role = admin_access(request.user)
        name = f"{view.__class__.__module__}.{view.__class__.__name__}"
        writing = getattr(request, "method", "GET") not in SAFE_METHODS
        if not may(role, name, writing):
            raise PermissionDenied(
                {
                    "code": "role_cannot",
                    "detail": f"Your role ({LABELS.get(role, 'Viewer')}) "
                    "can't do this. Ask a Full admin.",
                }
            )
        from .roles import STEP_UP_VIEWS

        if writing and name in STEP_UP_VIEWS:
            from .admin_step_up import is_fresh

            if not is_fresh(request):
                raise PermissionDenied(
                    {
                        "code": "step_up_required",
                        "detail": "Enter your authenticator code to continue.",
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

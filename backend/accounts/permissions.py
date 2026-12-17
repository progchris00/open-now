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


# UI31-7: the only admin writes a Support admin may make. Everything else
# (money, settings, areas, approvals, staff, reviews, blocks, places, roles)
# is refused with 403 support_read_only. Deny by default: a new view is
# closed to Support until it is added here.
SUPPORT_CAN_WRITE = frozenset(
    {
        # Messages and complaints.
        "inbox.views.AdminMessagesView",
        "inbox.views.AdminTypingView",
        "support.views.AdminResolveView",
        # Orders: give a waiting order a rider; nudge shops.
        "riders.task_views.AdminAssignView",
        "ops.views.ShopPokeView",
        "ops.views.ShopPokeManyView",
        # Their own sign-in and alerts.
        "accounts.views.AdminPasswordView",
        "accounts.views.AdminEndSessionView",
        "accounts.views.AdminEndOtherSessionsView",
        "accounts.views.AdminAlertsView",
        "accounts.views.AdminRegenerateCodesView",
        "accounts.views.AdminNewAuthenticatorView",
        "accounts.views.AdminConfirmAuthenticatorView",
        # Their own view choices (per admin, no effect on others).
        "ops.preferences.DashboardPreferenceView",
        "ops.preferences.SearchPreferenceView",
        "ops.preferences.OrdersTablePreferenceView",
        "ops.preferences.TablesPreferenceView",
        "ops.preferences.OrdersFiltersPreferenceView",
        "ops.preferences.ShopsTodayPreferenceView",
        "ops.preferences.ShopPagePreferenceView",
        "ops.preferences.PageViewView",
        "ops.preferences.RiderPagePreferenceView",
        "ops.saved_views.SavedViewsView",
        "ops.figures.FigureListView",
        "ops.figures.FigurePreviewView",
        "ops.figures.FigureDetailView",
    }
)


# UI32-1: reads a Support admin may not make: files of personal data.
SUPPORT_CANNOT_READ = frozenset({"ops.order_export.OrderExportView"})


def admin_access(user) -> str:
    """full | support. Django staff with no admin account count as full."""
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
        method = getattr(request, "method", "GET")
        if admin_access(request.user) == "support":
            name = f"{view.__class__.__module__}.{view.__class__.__name__}"
            writing = method not in SAFE_METHODS
            if (writing and name not in SUPPORT_CAN_WRITE) or (
                not writing and name in SUPPORT_CANNOT_READ
            ):
                raise PermissionDenied(
                    {
                        "code": "support_read_only",
                        "detail": "Your role can't do this. Ask a Full admin.",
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

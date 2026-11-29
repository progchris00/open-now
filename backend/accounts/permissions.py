"""Role permission classes (S1-11.1).

Every route names the role it serves. A role class admits only signed-in
users whose account has that role and is active; an admin route uses IsAdmin,
which also admits Django staff (people managing the pilot in /admin).
"""

from __future__ import annotations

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
    role = Account.Role.MERCHANT


class IsRider(_HasRole):
    role = Account.Role.RIDER


class IsAdmin(_HasRole):
    role = Account.Role.ADMIN

    def has_permission(self, request, view) -> bool:
        if getattr(request.user, "is_staff", False):
            return True
        return super().has_permission(request, view)

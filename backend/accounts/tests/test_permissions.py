"""Each role reaches only its own data (S1-11.1)."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from .conftest import make_user

ROLE_CLASSES = ("IsCustomer", "IsMerchant", "IsRider", "IsAdmin")


@pytest.mark.parametrize(
    "url,method",
    [
        ("/api/admin/settings", "get"),
        ("/api/admin/audit", "get"),
        ("/api/admin/cash/corrections", "post"),
    ],
)
@pytest.mark.parametrize("role", ["customer", "merchant", "rider"])
def test_customer_blocked_from_admin(api, set_settings, role, url, method) -> None:
    response = getattr(api(make_user(role)), method)(url, {}, format="json")

    assert response.status_code == 403


def test_admin_role_reaches_admin_endpoints(api, set_settings) -> None:
    response = api(make_user("admin")).get("/api/admin/settings")

    assert response.status_code == 200


@pytest.mark.parametrize(
    "role,expected",
    [
        ("customer", {"IsCustomer"}),
        ("merchant", {"IsMerchant"}),
        ("rider", {"IsRider"}),
        ("admin", {"IsAdmin"}),
    ],
)
def test_role_permissions_admit_only_their_role(set_settings, role, expected) -> None:
    from accounts import permissions

    request = SimpleNamespace(user=make_user(role))
    allowed = {
        name
        for name in ROLE_CLASSES
        if getattr(permissions, name)().has_permission(request, None)
    }

    assert allowed == expected


def test_role_permissions_refuse_anonymous_and_paused(set_settings) -> None:
    from django.contrib.auth.models import AnonymousUser

    from accounts import permissions
    from accounts.models import Account

    anonymous = SimpleNamespace(user=AnonymousUser())
    assert not permissions.IsCustomer().has_permission(anonymous, None)

    user = make_user("rider")
    Account.objects.filter(user=user).update(status="paused")
    user.refresh_from_db()
    assert not permissions.IsRider().has_permission(SimpleNamespace(user=user), None)


def test_role_of_user_without_account_is_none(set_settings) -> None:
    from django.contrib.auth import get_user_model

    from accounts.permissions import role_of

    user = get_user_model().objects.create_user(username="no-account-user")
    assert role_of(user) is None


def test_django_staff_count_as_admin(set_settings) -> None:
    from django.contrib.auth import get_user_model

    from accounts.permissions import IsAdmin

    staff = get_user_model().objects.create_user(username="staff-user", is_staff=True)
    assert IsAdmin().has_permission(SimpleNamespace(user=staff), None)

"""UI10-7: an owner admin can reset another admin's authenticator."""

from __future__ import annotations

import time

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from .conftest import make_user


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from accounts import admin_alerts

    monkeypatch.setattr(admin_alerts, "_text", lambda **kw: sent.append(kw))
    return sent


def with_app(user):
    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    AdminAuthenticator.objects.create(
        user=user, secret=new_secret(), confirmed_at=timezone.now()
    )
    return user


def code(user) -> str:
    from accounts.totp import totp

    user.admin_authenticator.refresh_from_db()
    return totp(user.admin_authenticator.secret, int(time.time()) // 30)


@pytest.fixture
def owner(set_settings):
    from django.core.cache import cache

    cache.clear()
    user = with_app(make_user("admin"))
    call_command("make_owner", user.account.mobile)
    user.account.refresh_from_db()
    return user


def client(user):
    from rest_framework.test import APIClient

    c = APIClient()
    c.force_authenticate(user)
    return c


def reset(by, target, **extra):
    body = {"reason": "Lost phone", "confirm": "RESET", "code": code(by), **extra}
    return client(by).post(
        f"/api/admin/team/{target.account.pk}/reset-authenticator", body, format="json"
    )


def test_owner_resets_another_admin(owner, texts) -> None:
    from accounts.models import AdminAuthenticator, AdminRecoveryCode
    from audit.models import AuditLog

    target = with_app(make_user("admin"))
    AdminRecoveryCode.objects.create(user=target, code_hash="x")
    reply = reset(owner, target)
    assert reply.status_code == 200, reply.content
    assert not AdminAuthenticator.objects.filter(user=target).exists()
    assert not AdminRecoveryCode.objects.filter(user=target).exists()
    entry = AuditLog.objects.get(what="admin.mfa_reset_by_owner")
    assert entry.after["reason"] == "Lost phone"
    assert texts and texts[-1]["to"] == target.account.mobile


def test_rules(owner) -> None:
    target = with_app(make_user("admin"))
    plain = with_app(make_user("admin"))
    assert reset(plain, target).status_code == 403
    assert reset(owner, target, confirm="reset").status_code == 400
    assert reset(owner, target, code="000000").status_code == 400
    assert reset(owner, owner).status_code == 400
    customer = make_user("customer")
    assert (
        client(owner)
        .post(
            f"/api/admin/team/{customer.account.pk}/reset-authenticator",
            {"reason": "x", "confirm": "RESET", "code": code(owner)},
            format="json",
        )
        .status_code
        == 404
    )


def test_team_shows_owners_and_whether_you_are_one(owner) -> None:
    other = make_user("admin")
    rows = {r["mobile"]: r for r in client(owner).get("/api/admin/team").json()}
    assert rows[owner.account.mobile]["is_owner"] is True
    assert rows[other.account.mobile]["is_owner"] is False
    assert rows[other.account.mobile]["id"] == other.account.pk


def test_make_owner_command_keeps_at_least_one(owner) -> None:
    with pytest.raises(CommandError):
        call_command("make_owner", owner.account.mobile, "--remove")
    second = make_user("admin")
    call_command("make_owner", second.account.mobile)
    call_command("make_owner", owner.account.mobile, "--remove")
    owner.account.refresh_from_db()
    assert owner.account.is_owner is False
    with pytest.raises(CommandError):
        call_command("make_owner", make_user("customer").account.mobile)

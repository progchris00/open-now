"""UI34-2: a Full admin adds an admin from the app (name, mobile, role).
The new admin gets a one-time setup link (24 hours) to set a password;
their first sign-in then sets up the authenticator. Full admins can also
switch an admin off or on."""

from __future__ import annotations

from datetime import timedelta

import pytest

from ops.tests.test_admin_roles_ui31 import admin

URL = "/api/admin/team"


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    monkeypatch.setattr(
        "accounts.admin_alerts._text", lambda **kwargs: sent.append(kwargs)
    )
    return sent


@pytest.fixture(autouse=True)
def clear_limits():
    from django.core.cache import cache

    cache.clear()


def invite(api, by, mobile="09175550001", access="finance", name="Bea Santos"):
    return api(by).post(
        URL, {"name": name, "mobile": mobile, "access": access}, format="json"
    )


def token_of(texts) -> str:
    """UI35: the link only goes to the new admin's phone, so read the text."""
    import re

    return re.search(r"token=([\w-]+)", texts[-1]["message"]).group(1)


def confirm_app(api, token: str) -> None:
    """UI35: step 1 of setup, the authenticator app."""
    from accounts.totp import current_step, totp

    start = api().post("/api/admin/setup/start", {"token": token}, format="json")
    assert start.status_code == 200, start.data
    code = totp(start.data["secret"], current_step())
    reply = api().post(
        "/api/admin/setup/authenticator", {"token": token, "code": code}, format="json"
    )
    assert reply.status_code == 200, reply.data


def test_full_admin_adds_an_admin_with_a_role(api, set_settings, texts) -> None:
    from accounts.models import Account
    from audit.models import AuditLog

    reply = invite(api, admin())
    assert reply.status_code == 201, reply.data
    new = Account.objects.get(mobile="+639175550001")
    assert new.role == "admin" and new.admin_access == "finance"
    assert new.name == "Bea Santos" and new.status == "active"
    assert not new.user.has_usable_password()
    # UI35: the link goes only to their phone, never back to the Full admin.
    assert "setup_url" not in reply.data
    assert reply.data["sent_to"] == "+639175550001"
    assert reply.data["member"]["set_up"] is False
    assert texts and texts[0]["to"] == "+639175550001"
    assert "/admin/setup?token=" in texts[0]["message"]
    entry = AuditLog.objects.filter(what="admin.invited").latest("when")
    assert entry.after == {"admin_access": "finance"}


def test_role_defaults_to_viewer(api, set_settings, texts) -> None:
    from accounts.models import Account

    reply = api(admin()).post(
        URL, {"name": "Cy", "mobile": "09175550002"}, format="json"
    )
    assert reply.status_code == 201
    assert Account.objects.get(mobile="+639175550002").admin_access == "viewer"


def test_number_already_used_is_refused(api, set_settings, texts) -> None:
    from catalog.tests.factories import make_user

    customer = make_user("customer")
    reply = invite(api, admin(), mobile=customer.account.mobile)
    assert reply.status_code == 400
    assert reply.data["code"] == "number_taken"


def test_bad_mobile_is_refused(api, set_settings, texts) -> None:
    reply = invite(api, admin(), mobile="12345")
    assert reply.status_code == 400


@pytest.mark.parametrize("role", ["support", "finance", "viewer"])
def test_only_full_can_add(api, set_settings, texts, role) -> None:
    reply = invite(api, admin(role))
    assert reply.status_code == 403
    assert reply.data["code"] == "role_cannot"


def test_invites_are_limited(api, set_settings, texts) -> None:
    boss = admin()
    for n in range(10):
        assert invite(api, boss, mobile=f"0917555{n:04d}").status_code == 201
    assert invite(api, boss, mobile="09175559999").status_code == 429


def test_setup_link_sets_the_password_once(api, set_settings, texts) -> None:
    from accounts.models import Account
    from audit.models import AuditLog

    invite(api, admin())
    token = token_of(texts)
    confirm_app(api, token)
    reply = api().post(
        "/api/admin/setup",
        {"token": token, "password": "a long new admin passphrase"},
        format="json",
    )
    assert reply.status_code == 200, reply.data
    new = Account.objects.get(mobile="+639175550001")
    assert new.user.check_password("a long new admin passphrase")
    assert AuditLog.objects.filter(what="admin.setup_done").exists()
    again = api().post(
        "/api/admin/setup",
        {"token": token, "password": "another long passphrase"},
        format="json",
    )
    assert again.status_code == 400 and again.data["code"] == "link_expired"


def test_setup_link_expires_after_a_day(api, set_settings, texts) -> None:
    from accounts.models import AdminInvite

    invite(api, admin())
    token = token_of(texts)
    AdminInvite.objects.update(
        expires_at=AdminInvite.objects.first().expires_at - timedelta(days=2)
    )
    reply = api().post(
        "/api/admin/setup",
        {"token": token, "password": "a long new admin passphrase"},
        format="json",
    )
    assert reply.status_code == 400 and reply.data["code"] == "link_expired"


def test_setup_needs_a_strong_password(api, set_settings, texts) -> None:
    invite(api, admin())
    token = token_of(texts)
    confirm_app(api, token)
    reply = api().post(
        "/api/admin/setup", {"token": token, "password": "short"}, format="json"
    )
    assert reply.status_code == 400 and reply.data["code"] == "weak_password"


def test_tokens_are_stored_hashed(api, set_settings, texts) -> None:
    from accounts.models import AdminInvite

    invite(api, admin())
    token = token_of(texts)
    stored = AdminInvite.objects.get()
    assert token not in stored.token_hash
    assert len(stored.token_hash) == 64


def test_resend_kills_the_old_link(api, set_settings, texts) -> None:
    from accounts.models import Account

    boss = admin()
    invite(api, boss)
    old = token_of(texts)
    new_admin = Account.objects.get(mobile="+639175550001")
    reply = api(boss).post(f"{URL}/{new_admin.pk}/invite", format="json")
    assert reply.status_code == 200
    assert "setup_url" not in reply.data
    fresh = token_of(texts)
    assert fresh != old
    dead = api().post(
        "/api/admin/setup",
        {"token": old, "password": "a long new admin passphrase"},
        format="json",
    )
    assert dead.status_code == 400
    confirm_app(api, fresh)
    ok = api().post(
        "/api/admin/setup",
        {"token": fresh, "password": "a long new admin passphrase"},
        format="json",
    )
    assert ok.status_code == 200


def test_resend_only_before_setup(api, set_settings, texts) -> None:
    other = admin()
    other.set_password("already set long password")
    other.save()
    reply = api(admin()).post(f"{URL}/{other.account.pk}/invite", format="json")
    assert reply.status_code == 400 and reply.data["code"] == "already_set_up"


def test_setup_tries_are_limited(api, set_settings) -> None:
    for _ in range(10):
        api().post(
            "/api/admin/setup",
            {"token": "nope", "password": "a long new admin passphrase"},
            format="json",
        )
    reply = api().post(
        "/api/admin/setup",
        {"token": "nope", "password": "a long new admin passphrase"},
        format="json",
    )
    assert reply.status_code == 429


def test_switch_off_and_on(api, set_settings, texts, monkeypatch) -> None:
    from accounts.models import Account
    from audit.models import AuditLog

    ended: list[int] = []
    monkeypatch.setattr(
        "accounts.views.end_sessions", lambda user_id: ended.append(user_id) or 1
    )
    boss, other = admin(), admin("support")
    reply = api(boss).post(
        f"{URL}/{other.account.pk}/status", {"active": False}, format="json"
    )
    assert reply.status_code == 200, reply.data
    other.account.refresh_from_db()
    other.refresh_from_db()
    assert other.account.status == Account.Status.DISABLED
    assert other.is_active is False
    assert ended == [other.pk]
    assert AuditLog.objects.filter(what="admin.switched_off").exists()
    reply = api(boss).post(
        f"{URL}/{other.account.pk}/status", {"active": True}, format="json"
    )
    assert reply.status_code == 200
    other.account.refresh_from_db()
    assert other.account.status == Account.Status.ACTIVE
    assert other.account.admin_access == "support"


def test_cannot_switch_off_yourself(api, set_settings, texts) -> None:
    me = admin()
    admin()
    reply = api(me).post(
        f"{URL}/{me.account.pk}/status", {"active": False}, format="json"
    )
    assert reply.status_code == 400 and reply.data["code"] == "self"


def test_cannot_switch_off_the_last_full_admin(api, set_settings, texts) -> None:
    from django.contrib.auth import get_user_model

    from accounts.models import Account

    Account.objects.filter(role="admin").update(admin_access="viewer")
    only = admin()
    boss = get_user_model().objects.create_superuser(username="ui34-boss", password="x")
    reply = api(boss).post(
        f"{URL}/{only.account.pk}/status", {"active": False}, format="json"
    )
    assert reply.status_code == 400 and reply.data["code"] == "last_full"


def test_team_rows_say_whether_set_up(api, set_settings, texts) -> None:
    boss = admin()
    boss.set_password("a long enough password here")
    boss.save()
    invite(api, boss)
    rows = {r["mobile"]: r for r in api(boss).get(URL).json()}
    assert rows["+639175550001"]["set_up"] is False
    assert rows[boss.account.mobile]["set_up"] is True

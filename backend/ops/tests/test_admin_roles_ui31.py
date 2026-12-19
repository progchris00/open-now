"""UI31-7: admin roles. Full admins do everything; Support admins can see
every admin page but only write where accounts.permissions allows it."""

from __future__ import annotations

import re

import pytest

from catalog.tests.factories import make_user


def admin(access: str = "full"):
    user = make_user("admin")
    user.account.admin_access = access
    user.account.save(update_fields=["admin_access"])
    return user


@pytest.fixture
def support(set_settings):
    return admin("support")


def admin_writes():
    """Every admin route with a write method, as (path, method, view name)."""
    from django.urls import get_resolver

    from accounts.permissions import IsAdmin

    def walk(patterns, prefix=""):
        for p in patterns:
            if hasattr(p, "url_patterns"):
                yield from walk(p.url_patterns, prefix + str(p.pattern))
            else:
                yield prefix + str(p.pattern), p.callback

    for path, callback in walk(get_resolver().url_patterns):
        cls = getattr(callback, "cls", None)
        perms = getattr(cls, "permission_classes", []) if cls else []
        if not any(isinstance(x, type) and issubclass(x, IsAdmin) for x in perms):
            continue
        url = "/" + re.sub(r"<(?:int|str):[a-z_]+>", "1", path)
        for method in ("post", "put", "patch", "delete"):
            if hasattr(cls, method):
                yield url, method, f"{cls.__module__}.{cls.__name__}"


def test_support_writes_only_where_allowed(api, support) -> None:
    from accounts.roles import OWN_VIEWS, ROLE_CAPS, VIEW_CAP

    SUPPORT_CAN_WRITE = OWN_VIEWS | {
        n for n, caps in VIEW_CAP.items() if caps & ROLE_CAPS["support"]
    }

    client = api(support)
    refused, allowed = [], []
    for url, method, name in admin_writes():
        reply = getattr(client, method)(url, {}, format="json")
        is_refused = (
            reply.status_code == 403
            and isinstance(reply.data, dict)
            and reply.data.get("code") == "role_cannot"
        )
        (refused if is_refused else allowed).append(name)
        if name in SUPPORT_CAN_WRITE:
            assert not is_refused, f"{name} should be open to Support"
        else:
            assert is_refused, f"{name} ({method} {url}) should refuse Support"
    assert "billing.views.AdminBillPaymentView" in refused
    assert "support.views.AdminResolveView" in allowed


def test_support_can_still_read(api, support) -> None:
    assert api(support).get("/api/admin/audit").status_code == 200


def test_full_admin_unchanged(api, set_settings) -> None:
    reply = api(admin()).post("/api/admin/bills/1/payments", {}, format="json")
    assert not (reply.status_code == 403 and reply.data.get("code") == "role_cannot")


def test_me_says_the_access(api, support) -> None:
    assert api(support).get("/api/auth/me").json()["admin_access"] == "support"


def test_roles_api_rules(api, set_settings) -> None:
    me, other, third = admin(), admin(), admin("support")
    client = api(me)
    team = {row["id"]: row for row in client.get("/api/admin/team").json()}
    assert team[other.account.pk]["admin_access"] == "full"

    url = f"/api/admin/team/{other.account.pk}/access"
    assert client.post(url, {"access": "support"}, format="json").status_code == 200
    other.account.refresh_from_db()
    assert other.account.admin_access == "support"

    # Not your own role.
    mine = f"/api/admin/team/{me.account.pk}/access"
    assert client.post(mine, {"access": "support"}, format="json").status_code == 400
    # Support can't change roles.
    third_client = api(third)
    assert third_client.post(url, {"access": "full"}, format="json").status_code == 403
    # A bad value.
    assert client.post(url, {"access": "boss"}, format="json").status_code == 400


def test_the_last_full_admin_stays_full(api, set_settings) -> None:
    from accounts.models import Account

    Account.objects.filter(role="admin").update(admin_access="support")
    me, only = admin("support"), admin()
    # The staff fallback: a Django superuser acting with no Account is Full.
    from django.contrib.auth import get_user_model

    boss = get_user_model().objects.create_superuser(username="ui31-boss", password="x")
    reply = api(boss).post(
        f"/api/admin/team/{only.account.pk}/access",
        {"access": "support"},
        format="json",
    )
    assert reply.status_code == 400
    assert reply.data["code"] == "last_full"
    assert me  # a Support admin exists too


def test_change_is_audited(api, set_settings) -> None:
    from audit.models import AuditLog

    me, other = admin(), admin()
    api(me).post(
        f"/api/admin/team/{other.account.pk}/access",
        {"access": "support"},
        format="json",
    )
    entry = AuditLog.objects.filter(what="admin.access_changed").latest("when")
    assert entry.before == {"admin_access": "full"}
    assert entry.after == {"admin_access": "support"}


def test_last_full_counts_only_active_admins_ui32(api, set_settings) -> None:
    from accounts.models import Account

    Account.objects.filter(role="admin").update(admin_access="support")
    me = admin()
    gone = admin()
    gone.account.status = Account.Status.DISABLED
    gone.account.save(update_fields=["status"])
    other = admin("support")
    # Only `me` is an active Full admin; a disabled Full admin doesn't count.
    from django.contrib.auth import get_user_model

    boss = get_user_model().objects.create_superuser(username="ui32-boss", password="x")
    reply = api(boss).post(
        f"/api/admin/team/{me.account.pk}/access", {"access": "support"}, format="json"
    )
    assert reply.status_code == 400 and reply.data["code"] == "last_full"
    # Changing the disabled one is fine.
    reply = api(boss).post(
        f"/api/admin/team/{gone.account.pk}/access",
        {"access": "support"},
        format="json",
    )
    assert reply.status_code == 200
    assert other


def test_command_counts_only_active_admins_ui32(set_settings) -> None:
    from django.core.management import CommandError, call_command

    from accounts.models import Account

    Account.objects.filter(role="admin").update(admin_access="support")
    me = admin()
    gone = admin()
    gone.account.status = Account.Status.DISABLED
    gone.account.save(update_fields=["status"])
    with pytest.raises(CommandError):
        call_command("set_admin_access", me.account.mobile, "support")


def test_team_hides_switched_off_admins_ui32(api, set_settings) -> None:
    from accounts.models import Account

    me = admin()
    gone = admin()
    gone.account.status = Account.Status.DISABLED
    gone.account.save(update_fields=["status"])
    rows = api(me).get("/api/admin/team").json()
    assert gone.account.pk not in [r["id"] for r in rows]
    everyone = api(me).get("/api/admin/team?all=1").json()
    assert gone.account.pk in [r["id"] for r in everyone]


def test_support_cannot_export_orders_ui32(api, support) -> None:
    from accounts.roles import READ_CAP

    assert "ops.order_export.OrderExportView" in READ_CAP
    reply = api(support).get("/api/admin/orders/export?file=csv")
    assert reply.status_code == 403
    assert reply.data["code"] == "role_cannot"


def test_full_admin_can_export_orders_ui32(api, set_settings) -> None:
    assert api(admin()).get("/api/admin/orders/export?file=csv").status_code == 200

"""UI33-1: seven admin roles. Each role may change only what its
capabilities allow; everything else is 403 role_cannot. Deny by default."""

from __future__ import annotations

import pytest

from ops.tests.test_admin_roles_ui31 import admin, admin_writes

# What each role may change, from the plan's table (besides its own views).
ALLOWED = {
    "support": {
        "inbox.views.AdminMessagesView",
        "inbox.views.AdminTypingView",
        "support.views.AdminResolveView",
        "riders.task_views.AdminAssignView",
        "ops.views.ShopPokeView",
        "ops.views.ShopPokeManyView",
    },
    "finance": {
        "inbox.views.AdminMessagesView",
        "inbox.views.AdminTypingView",
        "billing.views.AdminBillPaymentView",
        "cash.views.CashCorrectionView",
        "ops.views.CashCaseDecisionView",
        "riders.views.AdminRiderSettleView",
    },
    "operations": {
        "inbox.views.AdminMessagesView",
        "inbox.views.AdminTypingView",
        "support.views.AdminResolveView",
        "riders.task_views.AdminAssignView",
        "ops.views.ShopPokeView",
        "ops.views.ShopPokeManyView",
        "riders.delivery_views.AdminMarkDeliveredView",
        "ops.area_views.AdminAreaListView",
        "ops.area_views.AdminAreaDetailView",
        "ops.views.AreaPauseView",
        "places.fix_views.FixView",
        "shops.admin_views.AdminShopStatusView",
        "riders.views.AdminRiderStatusView",
        "riders.views.AdminRiderSettleView",
    },
    "onboarding": {
        "inbox.views.AdminMessagesView",
        "inbox.views.AdminTypingView",
        "shops.admin_views.AdminApproveShopView",
        "riders.views.AdminApproveRiderView",
        "shops.profile_views.AdminReviewDocumentView",
        "shops.profile_views.AdminShopNameView",
        "orders.payment_views.AdminQrReviewView",
        "shops.staff_views.AdminShopStaffView",
        "shops.staff_views.AdminShopMemberView",
        "shops.admin_views.AdminShopStatusView",
        "riders.views.AdminRiderStatusView",
    },
    "trust": {
        "inbox.views.AdminMessagesView",
        "inbox.views.AdminTypingView",
        "support.views.AdminResolveView",
        "reviews.views.AdminHideView",
        "support.views.AdminBlocksView",
        "support.views.AdminUnblockView",
        "accounts.customer_status.AdminCustomerStatusView",
    },
    "viewer": set(),
}


def refused(reply) -> bool:
    return (
        reply.status_code == 403
        and isinstance(reply.data, dict)
        and reply.data.get("code") == "role_cannot"
    )


def test_every_admin_write_is_classified() -> None:
    from accounts.roles import OWN_VIEWS, VIEW_CAP

    missing = {n for _, _, n in admin_writes()} - OWN_VIEWS - set(VIEW_CAP)
    assert not missing, f"classify these in accounts/roles.py: {sorted(missing)}"


@pytest.mark.parametrize("role", sorted(ALLOWED))
def test_role_writes_match_the_table(api, set_settings, role) -> None:
    from accounts.roles import OWN_VIEWS

    client = api(admin(role))
    for url, method, name in admin_writes():
        reply = getattr(client, method)(url, {}, format="json")
        if name in ALLOWED[role] or name in OWN_VIEWS:
            assert not refused(reply), f"{role} should be allowed {name}"
        else:
            assert refused(reply), f"{role} should be refused {name} ({method} {url})"
            assert reply.data["detail"].startswith("Your role (")


def test_full_is_never_refused(api, set_settings) -> None:
    client = api(admin("full"))
    for url, method, name in admin_writes():
        assert not refused(getattr(client, method)(url, {}, format="json")), name


def test_unknown_role_acts_as_viewer(set_settings) -> None:
    from accounts.roles import may

    assert not may("", "support.views.AdminResolveView", writing=True)
    assert not may("boss", "support.views.AdminResolveView", writing=True)
    assert may("boss", "ops.preferences.TablesPreferenceView", writing=True)


def test_unlisted_view_is_full_only() -> None:
    from accounts.roles import may

    assert may("full", "made.up.NewView", writing=True)
    for role in ALLOWED:
        assert not may(role, "made.up.NewView", writing=True)


@pytest.mark.parametrize(
    ("role", "ok"),
    [("full", True), ("finance", True), ("support", False), ("viewer", False)],
)
def test_export_needs_export(api, set_settings, role, ok) -> None:
    reply = api(admin(role)).get("/api/admin/orders/export?file=csv")
    assert (reply.status_code == 200) is ok
    if not ok:
        assert refused(reply)


def test_me_carries_caps(api, set_settings) -> None:
    body = api(admin("finance")).get("/api/auth/me").json()
    assert body["admin_access"] == "finance"
    assert set(body["admin_caps"]) == {"messages", "money", "export"}


def test_roles_list(api, set_settings) -> None:
    rows = api(admin("viewer")).get("/api/admin/roles").json()
    assert [r["key"] for r in rows] == [
        "full",
        "support",
        "finance",
        "operations",
        "onboarding",
        "trust",
        "viewer",
    ]
    finance = next(r for r in rows if r["key"] == "finance")
    assert finance["label"] == "Finance" and "export" in finance["caps"]


def test_full_can_set_every_role(api, set_settings) -> None:
    boss = admin("full")
    admin("full")
    target = admin("support")
    for role in ("finance", "operations", "onboarding", "trust", "viewer", "full"):
        reply = api(boss).post(
            f"/api/admin/team/{target.account.pk}/access",
            {"access": role},
            format="json",
        )
        assert reply.status_code == 200, (role, reply.data)


def test_command_takes_every_role(set_settings) -> None:
    from django.core.management import call_command

    admin("full")
    target = admin("viewer")
    call_command("set_admin_access", target.account.mobile, "finance")
    target.account.refresh_from_db()
    assert target.account.admin_access == "finance"


def test_make_admin_starts_as_viewer_unless_first(set_settings) -> None:
    from django.core.management import call_command

    from accounts.models import Account

    Account.objects.filter(role="admin").update(role="customer")
    call_command("make_admin", "09170000001")
    first = Account.objects.get(mobile="+639170000001")
    assert first.admin_access == "full"
    call_command("make_admin", "09170000002")
    assert Account.objects.get(mobile="+639170000002").admin_access == "viewer"

"""Admin roles (UI33-1): what each admin may change.

Every admin can see every page. A role is a set of capabilities; every admin
write view needs one of the capabilities listed for it in VIEW_CAP. A view
that is in neither VIEW_CAP nor OWN_VIEWS is Full only: deny by default, and
ops/tests/test_admin_roles_ui33.py fails until a new view is classified.

The web never decides this itself: /api/auth/me carries admin_caps and the
pages show only what those allow.
"""

from __future__ import annotations

FULL = "full"

# (key, label, one line for the role menu and the note at the top of pages)
ROLE_INFO: list[tuple[str, str, str]] = [
    ("full", "Full", "Can change everything, including settings and roles."),
    (
        "support",
        "Support",
        "Can message people, resolve complaints, assign riders and poke shops.",
    ),
    (
        "finance",
        "Finance",
        "Can record bill payments, settle cash and export orders.",
    ),
    (
        "operations",
        "Operations",
        "Can run the day: riders, shop and rider holds, areas and places.",
    ),
    (
        "onboarding",
        "Onboarding",
        "Can approve or reject shops and riders, documents and payment QRs.",
    ),
    (
        "trust",
        "Trust & Safety",
        "Can hide reviews, block numbers and resolve complaints.",
    ),
    ("viewer", "Viewer", "Can see everything but change nothing."),
]
ROLES = frozenset(key for key, _, _ in ROLE_INFO)
LABELS = {key: label for key, label, _ in ROLE_INFO}
SUMMARIES = {key: summary for key, _, summary in ROLE_INFO}

# Capabilities. settings and team belong to Full alone.
CAPS = (
    "messages",
    "complaints",
    "dispatch",
    "operations",
    "approvals",
    "money",
    "trust",
    "export",
    "settings",
    "team",
)

ROLE_CAPS: dict[str, frozenset[str]] = {
    "full": frozenset(CAPS),
    "support": frozenset({"messages", "complaints", "dispatch"}),
    "finance": frozenset({"messages", "money", "export"}),
    "operations": frozenset({"messages", "complaints", "dispatch", "operations"}),
    "onboarding": frozenset({"messages", "approvals"}),
    "trust": frozenset({"messages", "complaints", "trust"}),
    "viewer": frozenset(),
}

# Every admin may change their own sign-in, alerts and view choices.
OWN_VIEWS = frozenset(
    {
        "accounts.views.AdminStepUpView",
        "accounts.views.AdminPasswordView",
        "accounts.views.AdminEndSessionView",
        "accounts.views.AdminEndOtherSessionsView",
        "accounts.views.AdminAlertsView",
        "accounts.views.AdminRegenerateCodesView",
        "accounts.views.AdminNewAuthenticatorView",
        "accounts.views.AdminConfirmAuthenticatorView",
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

# Write view -> the capabilities that allow it (any one is enough).
VIEW_CAP: dict[str, frozenset[str]] = {
    # Messages and complaints.
    "inbox.views.AdminMessagesView": frozenset({"messages"}),
    "inbox.views.AdminTypingView": frozenset({"messages"}),
    "support.views.AdminResolveView": frozenset({"complaints"}),
    # Giving orders riders; nudging shops.
    "riders.task_views.AdminAssignView": frozenset({"dispatch"}),
    "ops.views.ShopPokeView": frozenset({"dispatch"}),
    "ops.views.ShopPokeManyView": frozenset({"dispatch"}),
    # Running the day.
    "riders.delivery_views.AdminMarkDeliveredView": frozenset({"operations"}),
    "ops.area_views.AdminAreaListView": frozenset({"operations"}),
    "ops.area_views.AdminAreaDetailView": frozenset({"operations"}),
    "ops.views.AreaPauseView": frozenset({"operations"}),
    "places.fix_views.FixView": frozenset({"operations"}),
    # Status is how a waiting shop or rider is rejected (Onboarding) and how
    # an active one is held or restored (Operations).
    "shops.admin_views.AdminShopStatusView": frozenset({"operations", "approvals"}),
    "riders.views.AdminRiderStatusView": frozenset({"operations", "approvals"}),
    # UI37-3: asking a rider to settle cash is money work, or operations.
    "riders.views.AdminRiderSettleView": frozenset({"money", "operations"}),
    # Approvals.
    "shops.admin_views.AdminApproveShopView": frozenset({"approvals"}),
    "riders.views.AdminApproveRiderView": frozenset({"approvals"}),
    "shops.profile_views.AdminReviewDocumentView": frozenset({"approvals"}),
    "shops.profile_views.AdminShopNameView": frozenset({"approvals"}),
    "orders.payment_views.AdminQrReviewView": frozenset({"approvals"}),
    "shops.staff_views.AdminShopStaffView": frozenset({"approvals"}),
    "shops.staff_views.AdminShopMemberView": frozenset({"approvals"}),
    # Money.
    "billing.views.AdminBillPaymentView": frozenset({"money"}),
    "cash.views.CashCorrectionView": frozenset({"money"}),
    "ops.views.CashCaseDecisionView": frozenset({"money"}),
    # Trust & Safety.
    "reviews.views.AdminHideView": frozenset({"trust"}),
    "support.views.AdminBlocksView": frozenset({"trust"}),
    # UI56: disable or restore a customer account.
    "accounts.customer_status.AdminCustomerStatusView": frozenset({"trust"}),
    "support.views.AdminUnblockView": frozenset({"trust"}),
    # Full only.
    "settings_store.views.admin_setting": frozenset({"settings"}),
    "accounts.views.AdminAccessView": frozenset({"team"}),
    # UI34-2: adding admins, setup links, switching admins off or on.
    "accounts.views.AdminTeamView": frozenset({"team"}),
    "accounts.views.AdminResendInviteView": frozenset({"team"}),
    "accounts.views.AdminStatusView": frozenset({"team"}),
    "accounts.views.AdminOwnerResetView": frozenset({"team"}),
}

# UI36-1: writes that also need the authenticator code again within the last
# 10 minutes (accounts/admin_step_up.py): roles, admins, settings and money.
STEP_UP_VIEWS = frozenset(
    {
        "accounts.views.AdminAccessView",
        "accounts.views.AdminTeamView",
        "accounts.views.AdminResendInviteView",
        "accounts.views.AdminStatusView",
        "accounts.views.AdminOwnerResetView",
        "settings_store.views.admin_setting",
        "billing.views.AdminBillPaymentView",
        "cash.views.CashCorrectionView",
        "ops.views.CashCaseDecisionView",
    }
)

# Reads that need a capability: files of personal data.
READ_CAP: dict[str, frozenset[str]] = {
    "ops.order_export.OrderExportView": frozenset({"export"}),
}


def caps_of(role: str | None) -> frozenset[str]:
    """An unknown or blank role acts as Viewer, the safest."""
    return ROLE_CAPS.get(role or "", ROLE_CAPS["viewer"])


def may(role: str | None, view_name: str, writing: bool) -> bool:
    caps = caps_of(role)
    if writing:
        if view_name in OWN_VIEWS:
            return True
        return bool(VIEW_CAP.get(view_name, frozenset({"team"})) & caps)
    need = READ_CAP.get(view_name)
    return need is None or bool(need & caps)

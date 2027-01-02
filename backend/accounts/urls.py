from django.urls import path

from . import discount_id_views as dv
from . import profile_views as pv
from .customer_status import AdminCustomerStatusView
from .locked_support import LockedSupportView
from .privacy_views import PrivacyView
from .tier_views import MyTierView
from .views import (
    AdminAccessView,
    AdminAlertsView,
    AdminConfirmAuthenticatorView,
    AdminEndOtherSessionsView,
    AdminEndSessionView,
    AdminLoginView,
    AdminNewAuthenticatorView,
    AdminOwnerResetView,
    AdminPasswordView,
    AdminRecoveryView,
    AdminRegenerateCodesView,
    AdminResendInviteView,
    AdminRolesView,
    AdminSecurityView,
    AdminSessionsView,
    AdminSetupAuthenticatorView,
    AdminSetupStartView,
    AdminSetupView,
    AdminSignInHistoryView,
    AdminStatusView,
    AdminStepUpView,
    AdminTeamView,
    AdminVerifyView,
    LogoutView,
    MeView,
    RequestCodeView,
    VerifyCodeView,
)

urlpatterns = [
    path("auth/code", RequestCodeView.as_view(), name="auth-code"),
    path("auth/verify", VerifyCodeView.as_view(), name="auth-verify"),
    path(
        "auth/locked-support", LockedSupportView.as_view(), name="auth-locked-support"
    ),
    path("auth/logout", LogoutView.as_view(), name="auth-logout"),
    path("auth/me", MeView.as_view(), name="auth-me"),
    path("admin/login", AdminLoginView.as_view(), name="admin-login"),
    path("admin/mfa/verify", AdminVerifyView.as_view(), name="admin-mfa-verify"),
    path("admin/mfa/recovery", AdminRecoveryView.as_view(), name="admin-mfa-recovery"),
    path("admin/security", AdminSecurityView.as_view(), name="admin-security"),
    path("admin/security/sessions", AdminSessionsView.as_view(), name="admin-sessions"),
    path(
        "admin/security/sessions/end-others",
        AdminEndOtherSessionsView.as_view(),
        name="admin-sessions-end-others",
    ),
    path(
        "admin/security/sessions/<int:id>/end",
        AdminEndSessionView.as_view(),
        name="admin-session-end",
    ),
    path(
        "admin/security/history",
        AdminSignInHistoryView.as_view(),
        name="admin-sign-in-history",
    ),
    path("admin/security/password", AdminPasswordView.as_view(), name="admin-password"),
    path("admin/security/alerts", AdminAlertsView.as_view(), name="admin-alerts"),
    path("admin/team", AdminTeamView.as_view(), name="admin-team"),
    path(
        "admin/customers/<int:id>/status",
        AdminCustomerStatusView.as_view(),
        name="admin-customer-status",
    ),
    path("admin/team/<int:id>/access", AdminAccessView.as_view(), name="admin-access"),
    path("admin/roles", AdminRolesView.as_view(), name="admin-roles"),
    path(
        "admin/team/<int:id>/invite",
        AdminResendInviteView.as_view(),
        name="admin-resend-invite",
    ),
    path("admin/team/<int:id>/status", AdminStatusView.as_view(), name="admin-status"),
    path("admin/setup", AdminSetupView.as_view(), name="admin-setup"),
    path("admin/step-up", AdminStepUpView.as_view(), name="admin-step-up"),
    path("admin/setup/start", AdminSetupStartView.as_view(), name="admin-setup-start"),
    path(
        "admin/setup/authenticator",
        AdminSetupAuthenticatorView.as_view(),
        name="admin-setup-authenticator",
    ),
    path(
        "admin/team/<int:id>/reset-authenticator",
        AdminOwnerResetView.as_view(),
        name="admin-owner-reset",
    ),
    path(
        "admin/security/recovery-codes",
        AdminRegenerateCodesView.as_view(),
        name="admin-security-codes",
    ),
    path(
        "admin/security/authenticator",
        AdminNewAuthenticatorView.as_view(),
        name="admin-security-authenticator",
    ),
    path(
        "admin/security/authenticator/confirm",
        AdminConfirmAuthenticatorView.as_view(),
        name="admin-security-authenticator-confirm",
    ),
    path("me/addresses", pv.AddressListView.as_view(), name="addresses"),
    path("me/tier", MyTierView.as_view(), name="my-tier"),
    path("privacy", PrivacyView.as_view(), name="privacy"),
    path("me/addresses/<int:id>", pv.AddressDetailView.as_view(), name="address"),
    path("me/mobile/code", pv.NumberCodeView.as_view(), name="me-mobile-code"),
    path("me/mobile", pv.NumberChangeView.as_view(), name="me-mobile"),
    path("me/delete", pv.DeleteAccountView.as_view(), name="me-delete"),
    path("me/discount-ids", dv.DiscountIdListView.as_view(), name="discount-ids"),
    path(
        "me/discount-ids/<int:id>",
        dv.DiscountIdDetailView.as_view(),
        name="discount-id",
    ),
    path(
        "me/discount-ids/<int:id>/file",
        dv.MyDiscountIdFileView.as_view(),
        name="discount-id-file",
    ),
    path(
        "merchant/orders/<int:id>/discount-id",
        dv.ShopDiscountIdFileView.as_view(),
        name="order-discount-id",
    ),
    path(
        "admin/discount-ids/<int:id>/file",
        dv.AdminDiscountIdFileView.as_view(),
        name="admin-discount-id-file",
    ),
]

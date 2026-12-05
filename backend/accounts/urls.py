from django.urls import path

from .views import (
    AdminConfirmAuthenticatorView,
    AdminLoginView,
    AdminNewAuthenticatorView,
    AdminRecoveryView,
    AdminRegenerateCodesView,
    AdminSecurityView,
    AdminVerifyView,
    LogoutView,
    MeView,
    RequestCodeView,
    VerifyCodeView,
)

urlpatterns = [
    path("auth/code", RequestCodeView.as_view(), name="auth-code"),
    path("auth/verify", VerifyCodeView.as_view(), name="auth-verify"),
    path("auth/logout", LogoutView.as_view(), name="auth-logout"),
    path("auth/me", MeView.as_view(), name="auth-me"),
    path("admin/login", AdminLoginView.as_view(), name="admin-login"),
    path("admin/mfa/verify", AdminVerifyView.as_view(), name="admin-mfa-verify"),
    path("admin/mfa/recovery", AdminRecoveryView.as_view(), name="admin-mfa-recovery"),
    path("admin/security", AdminSecurityView.as_view(), name="admin-security"),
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
]

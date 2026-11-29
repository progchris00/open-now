from django.urls import path

from .views import (
    AdminLoginView,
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
]

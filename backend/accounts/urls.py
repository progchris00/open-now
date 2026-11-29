from django.urls import path

from .views import LogoutView, MeView, RequestCodeView, VerifyCodeView

urlpatterns = [
    path("auth/code", RequestCodeView.as_view(), name="auth-code"),
    path("auth/verify", VerifyCodeView.as_view(), name="auth-verify"),
    path("auth/logout", LogoutView.as_view(), name="auth-logout"),
    path("auth/me", MeView.as_view(), name="auth-me"),
]

"""Accounts: who someone is on Openow and how they sign in (S1-10.1).

Every person signs in with a PH mobile number and a 6-digit text code. The
Django User holds the session; Account adds the Openow role, the verified
number and whether the account may be used.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models


class Account(models.Model):
    class Role(models.TextChoices):
        CUSTOMER = "customer", "Customer"
        MERCHANT = "merchant", "Merchant"
        RIDER = "rider", "Rider"
        ADMIN = "admin", "Admin"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        PAUSED = "paused", "Paused"
        DISABLED = "disabled", "Disabled"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="account"
    )
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.CUSTOMER)
    # Stored as +639XXXXXXXXX (accounts.phone.normalize_mobile).
    mobile = models.CharField(max_length=13, unique=True)
    name = models.CharField(max_length=120, blank=True, default="")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.ACTIVE
    )
    # UI56: why an admin disabled this account, shown to the person at sign-in.
    disabled_reason = models.CharField(max_length=300, blank=True, default="")
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # T1: worked out nightly and after each delivered order (accounts.tiers).
    tier = models.CharField(max_length=10, default="basic")
    # UI10-7: an owner admin may reset another admin's authenticator.
    is_owner = models.BooleanField(default=False)
    # UI31-7 / UI33-1: the admin's role. Every role sees everything; what
    # each may change is in accounts/roles.py. make_admin gives new admins
    # Viewer (the first one Full); the default only matters for old rows.
    admin_access = models.CharField(
        max_length=12,
        choices=[
            ("full", "Full"),
            ("support", "Support"),
            ("finance", "Finance"),
            ("operations", "Operations"),
            ("onboarding", "Onboarding"),
            ("trust", "Trust & Safety"),
            ("viewer", "Viewer"),
        ],
        default="full",
    )

    class Meta:
        ordering = ["pk"]

    def __str__(self) -> str:
        return f"{self.role} {self.mobile}"


class PhoneCode(models.Model):
    """One 6-digit code sent to a number. Only its hash is stored."""

    mobile = models.CharField(max_length=13, db_index=True)
    code_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]


class PhoneCodeAttempt(models.Model):
    """One wrong code entered for a number; enough of them block the number."""

    mobile = models.CharField(max_length=13, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]


class AdminAuthenticator(models.Model):
    """An admin's authenticator app secret (S2-01.1).

    confirmed_at is set by the first good code; last_step is the 30-second
    step of the last code used, so no code works twice.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="admin_authenticator",
    )
    secret = models.CharField(max_length=64)
    # A2: a new app being set up; it replaces secret once confirmed.
    pending_secret = models.CharField(max_length=64, blank=True, default="")
    confirmed_at = models.DateTimeField(null=True, blank=True)
    last_step = models.BigIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"Authenticator of user {self.user_id}"


class AdminRecoveryCode(models.Model):
    """A2: one admin recovery code. Only its HMAC is kept; it works once."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="admin_recovery_codes",
    )
    code_hash = models.CharField(max_length=64, db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"Recovery code of user {self.user_id}"


class Address(models.Model):
    """C7: a saved delivery address; checkout fills from the default one."""

    class Label(models.TextChoices):
        HOME = "home", "Home"
        WORK = "work", "Work"
        OTHER = "other", "Other"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="addresses"
    )
    label = models.CharField(max_length=10, choices=Label.choices, default=Label.HOME)
    barangay = models.CharField(max_length=120)
    # UI15-2: the PSGC barangay (city and province follow from it); the text
    # above stays for display and for rows not matched yet.
    place = models.ForeignKey(
        "places.Barangay",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    street = models.CharField(max_length=200)
    landmark = models.CharField(max_length=200, blank=True, default="")
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_default", "pk"]

    def __str__(self) -> str:
        return f"{self.get_label_display()} of {self.user}"


def _private_storage():
    from django.core.files.storage import storages

    return storages["private"]


class DiscountId(models.Model):
    """C8: a Senior/PWD ID photo the customer uploaded for the discount."""

    class Kind(models.TextChoices):
        SENIOR = "senior", "Senior citizen"
        PWD = "pwd", "PWD"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="discount_ids"
    )
    kind = models.CharField(max_length=10, choices=Kind.choices)
    name_on_id = models.CharField(max_length=120)
    photo = models.FileField(storage=_private_storage, upload_to="discount-ids/%Y/%m/")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    reason = models.CharField(max_length=200, blank=True, default="")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    # Z2 (RA 10173): when the customer agreed to share this ID with shops.
    consented_at = models.DateTimeField(null=True, blank=True)
    # The customer deleted it; the photo stays for disputes, then goes.
    deleted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-uploaded_at", "-pk"]

    def __str__(self) -> str:
        return f"{self.get_kind_display()} ID of {self.user}"


class Strike(models.Model):
    """T1: a refused, unreachable or unpaid COD order, or a confirmed fake
    order or false payment claim. Lasts strike_days."""

    class Reason(models.TextChoices):
        REFUSED = "refused", "Refused at the door"
        UNREACHABLE = "unreachable", "Not reachable"
        NOT_COLLECTED = "not_collected", "Payment not collected"
        FAKE_ORDER = "fake_order", "Fake order"
        FALSE_PAYMENT = "false_payment", "False payment claim"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="strikes"
    )
    reason = models.CharField(max_length=15, choices=Reason.choices)
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    class Meta:
        ordering = ["created_at", "pk"]


class AdminPreference(models.Model):
    """UI7-6: one admin's own choices (the dashboard's figures and cash panel)."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="admin_preference",
    )
    dashboard = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"preferences of {self.user_id}"


class AdminFigure(models.Model):
    """UI8-5: a figure one admin built from allow-listed pieces (ops.figures)."""

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="admin_figures"
    )
    name = models.CharField(max_length=40)
    panel = models.CharField(max_length=10, default="figures")
    measure = models.CharField(max_length=40)
    filters = models.JSONField(default=dict, blank=True)
    period = models.CharField(max_length=20, default="today")
    compare = models.CharField(max_length=20, default="none")
    warn_above = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    warn_below = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "pk"]

    def __str__(self) -> str:
        return self.name


class AdminSession(models.Model):
    """UI8-7: one signed-in admin browser, so it can be listed and ended."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="admin_sessions",
    )
    session_key = models.CharField(max_length=40, unique=True)
    user_agent = models.CharField(max_length=300, blank=True, default="")
    ip = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-last_seen_at", "-pk"]


class AdminSignInAttempt(models.Model):
    """UI8-7: every admin sign-in, good or not, for the history."""

    mobile = models.CharField(max_length=13, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True
    )
    ok = models.BooleanField(default=False)
    reason = models.CharField(max_length=60, blank=True, default="")
    user_agent = models.CharField(max_length=300, blank=True, default="")
    ip = models.GenericIPAddressField(null=True, blank=True)
    when = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-when", "-pk"]


class AdminInvite(models.Model):
    """UI34-2: a one-time link for a new admin to set their password.

    Only a SHA-256 of the token is kept. A link works once, for 24 hours;
    sending a new one deletes the old. The authenticator is still set up at
    the first sign-in, so a leaked link alone can't get anyone in.
    """

    account = models.ForeignKey(
        Account, on_delete=models.CASCADE, related_name="admin_invites"
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

"""UI14-1: one registry of how each admin setting looks and what it accepts.

The server owns everything about a setting: its group, label, kind of control,
unit, limits and whether a change needs extra care. The admin page builds each
control from this, and PATCH validates against it, so adding a setting means
one entry here (plus its seed migration and description).
"""

from __future__ import annotations

from dataclasses import dataclass

KINDS = (
    "number",
    "money",
    "percent",
    "minutes",
    "hours",
    "days",
    "seconds",
    "months",
    "km",
    "mb",
    "multiplier",
    "switch",
    "text",
    "url",
    "number_list",
)
UNITS = {
    "money": ("₱", ""),
    "percent": ("", "%"),
    "minutes": ("", "min"),
    "hours": ("", "hours"),
    "days": ("", "days"),
    "seconds": ("", "sec"),
    "months": ("", "months"),
    "km": ("", "km"),
    "mb": ("", "MB"),
    "multiplier": ("", "×"),
}


@dataclass(frozen=True)
class Group:
    id: str
    label: str
    summary: str
    icon: str


@dataclass(frozen=True)
class Spec:
    group: str
    label: str
    kind: str
    subgroup: str = ""
    min: float | None = None
    max: float | None = None
    whole: bool = False
    danger: bool = False
    locked: str = ""

    @property
    def python_type(self):
        if self.kind == "switch":
            return bool
        if self.kind in ("text", "url", "number_list"):
            return str
        return int if self.whole else (int, float)

    def rule(self) -> dict:
        """What PATCH accepts (type, min, max, a link)."""
        rule: dict = {"type": self.python_type}
        if self.min is not None:
            rule["min"] = self.min
        if self.max is not None:
            rule["max"] = self.max
        if self.kind == "url":
            rule["url"] = True
        return rule

    @property
    def step(self) -> float | None:
        if self.python_type is bool or self.python_type is str:
            return None
        return 1 if self.whole else 0.01


GROUPS = [
    Group(
        "orders",
        "Orders",
        "Timers and limits from checkout to acceptance.",
        "shopping-bag",
    ),
    Group(
        "delivery",
        "Delivery & riders",
        "Fees, offers, failed deliveries and rider tools.",
        "bike",
    ),
    Group(
        "money",
        "Payments & fees",
        "Cash limits, online payment and what shops pay.",
        "receipt",
    ),
    Group(
        "customers",
        "Customers & rewards",
        "Tiers, strikes and Balik Suki points.",
        "users",
    ),
    Group("shops", "Shops", "Check-in, documents, photos, reviews and areas.", "store"),
    Group(
        "signin",
        "Sign-in & messages",
        "Sign-in codes, sessions, SMS and chat texts.",
        "key",
    ),
    Group(
        "data",
        "Keeping data",
        "How long photos, chats and records are kept.",
        "archive",
    ),
    Group("other", "Other", "Settings this page doesn't group yet.", "wrench"),
]

SETTINGS: dict[str, Spec] = {
    "limit_new_customer": Spec(
        "orders",
        "Call-first total, new customer",
        "money",
        subgroup="Limits",
        min=0,
        danger=True,
    ),
    "limit_regular": Spec(
        "orders",
        "Call-first total, regular customer",
        "money",
        subgroup="Limits",
        min=0,
        danger=True,
    ),
    "open_orders_new": Spec(
        "orders",
        "Open orders, new customer",
        "number",
        subgroup="Limits",
        min=0,
        whole=True,
    ),
    "open_orders_regular": Spec(
        "orders",
        "Open orders, regular customer",
        "number",
        subgroup="Limits",
        min=0,
        whole=True,
    ),
    "status_undo_minutes": Spec(
        "orders",
        "Time to undo an order step",
        "minutes",
        subgroup="Timers",
        min=0,
        max=15,
        whole=True,
    ),
    "accept_minutes": Spec(
        "orders",
        "Time for a shop to accept",
        "minutes",
        subgroup="Timers",
        min=0,
        whole=True,
    ),
    "order_code_minutes": Spec(
        "orders",
        "Time to type the order code",
        "minutes",
        subgroup="Timers",
        min=1,
        max=60,
        whole=True,
    ),
    "unusual_item_quantity": Spec(
        "orders",
        "Unusual quantity of one item",
        "number",
        subgroup="Limits",
        min=2,
        whole=True,
    ),
    "unusual_orders_per_hour": Spec(
        "orders",
        "Unusual orders in one hour",
        "number",
        subgroup="Limits",
        min=2,
        whole=True,
    ),
    "no_rider_cancel_minutes": Spec(
        "orders",
        "Wait for a rider before free cancel",
        "minutes",
        subgroup="Timers",
        min=0,
        whole=True,
    ),
    "delivery_base_fee": Spec(
        "delivery", "Delivery base fee", "money", subgroup="Fees", min=0, danger=True
    ),
    "delivery_per_km": Spec(
        "delivery", "Delivery fee per km", "money", subgroup="Fees", min=0, danger=True
    ),
    "return_fee": Spec(
        "delivery",
        "Return fee to the rider",
        "money",
        subgroup="Fees",
        min=0,
        danger=True,
    ),
    "delivery_max_km": Spec(
        "delivery", "Far-pin warning distance", "km", subgroup="Fees", min=0
    ),
    "pickup_photo_max_mb": Spec(
        "delivery",
        "Largest pickup photo",
        "mb",
        subgroup="Rider tools",
        min=1,
        max=20,
        whole=True,
    ),
    "delivery_fee_round_to": Spec(
        "delivery",
        "Round delivery fees up to",
        "money",
        subgroup="Fees",
        min=0,
        max=20,
        whole=True,
        danger=True,
    ),
    "in_app_directions_enabled": Spec(
        "delivery", "In-app directions", "switch", subgroup="Rider tools"
    ),
    "delivery_photo_required": Spec(
        "delivery", "Delivery photo required", "switch", subgroup="Rider tools"
    ),
    "route_cache_seconds": Spec(
        "delivery",
        "Reuse a rider's route for",
        "seconds",
        subgroup="Rider tools",
        min=10,
        max=600,
        whole=True,
    ),
    "offer_minutes": Spec(
        "delivery",
        "Time for a rider to accept",
        "minutes",
        subgroup="Rider offers",
        min=0,
        whole=True,
    ),
    "offer_max_tries": Spec(
        "delivery",
        "Riders offered before admins",
        "number",
        subgroup="Rider offers",
        min=1,
        whole=True,
    ),
    "pickup_reassign_minutes": Spec(
        "delivery",
        "Ask for another rider after",
        "minutes",
        subgroup="Rider offers",
        min=0,
        whole=True,
    ),
    "failed_calls": Spec(
        "delivery",
        "Calls before a failed delivery",
        "number",
        subgroup="Failed deliveries",
        min=1,
        whole=True,
    ),
    "failed_wait_minutes": Spec(
        "delivery",
        "Wait at the door before failing",
        "minutes",
        subgroup="Failed deliveries",
        min=0,
        whole=True,
    ),
    "rider_orientation_url": Spec(
        "delivery", "Rider orientation video", "url", subgroup="Rider tools"
    ),
    "service_fee_per_order": Spec(
        "money",
        "Service fee per order",
        "money",
        subgroup="What shops pay",
        min=0,
        danger=True,
    ),
    "subscription_monthly": Spec(
        "money",
        "Shop monthly fee",
        "money",
        subgroup="What shops pay",
        min=0,
        danger=True,
    ),
    "free_months": Spec(
        "money",
        "Free months for a new shop",
        "months",
        subgroup="What shops pay",
        min=0,
        whole=True,
        danger=True,
    ),
    "bill_grace_days": Spec(
        "money",
        "Grace before an unpaid bill pauses",
        "days",
        subgroup="What shops pay",
        min=0,
        whole=True,
        danger=True,
    ),
    "online_payment_enabled": Spec(
        "money",
        "Online payment to shop QR",
        "switch",
        subgroup="Online payment",
        danger=True,
    ),
    "online_pay_minutes": Spec(
        "money",
        "Time to pay online",
        "minutes",
        subgroup="Online payment",
        min=5,
        max=60,
        whole=True,
        danger=True,
    ),
    "online_confirm_minutes": Spec(
        "money",
        "Time for a shop to check a payment",
        "minutes",
        subgroup="Online payment",
        min=5,
        max=60,
        whole=True,
        danger=True,
    ),
    "refund_due_hours": Spec(
        "money",
        "Time for a shop to refund",
        "hours",
        subgroup="Online payment",
        min=1,
        max=72,
        whole=True,
        danger=True,
    ),
    "cod_cap_basic": Spec(
        "money",
        "Cash limit, Basic",
        "money",
        subgroup="Cash limits",
        min=0,
        danger=True,
    ),
    "cod_cap_silver": Spec(
        "money",
        "Cash limit, Silver",
        "money",
        subgroup="Cash limits",
        min=0,
        danger=True,
    ),
    "cod_cap_gold": Spec(
        "money", "Cash limit, Gold", "money", subgroup="Cash limits", min=0, danger=True
    ),
    "cod_cap_diamond": Spec(
        "money",
        "Cash limit, Diamond",
        "money",
        subgroup="Cash limits",
        min=0,
        danger=True,
    ),
    "downpayment_percent": Spec(
        "money",
        "Online downpayment above cash limit",
        "percent",
        subgroup="Online payment",
        min=10,
        max=100,
        whole=True,
        danger=True,
    ),
    "survey_max_prompts": Spec(
        "customers",
        "Welcome survey re-offers",
        "number",
        subgroup="Accounts",
        min=0,
        max=10,
        whole=True,
    ),
    "saved_addresses_max": Spec(
        "customers",
        "Saved addresses",
        "number",
        subgroup="Accounts",
        min=1,
        max=20,
        whole=True,
    ),
    "tier_window_days": Spec(
        "customers",
        "Tier counting window",
        "days",
        subgroup="Tiers",
        min=30,
        max=730,
        whole=True,
    ),
    "tier_silver_orders": Spec(
        "customers",
        "Orders for Silver",
        "number",
        subgroup="Tiers",
        min=1,
        max=500,
        whole=True,
    ),
    "tier_gold_orders": Spec(
        "customers",
        "Orders for Gold",
        "number",
        subgroup="Tiers",
        min=1,
        max=500,
        whole=True,
    ),
    "tier_diamond_orders": Spec(
        "customers",
        "Orders for Diamond",
        "number",
        subgroup="Tiers",
        min=1,
        max=1000,
        whole=True,
    ),
    "tier_min_order_value": Spec(
        "customers",
        "Smallest order that counts",
        "money",
        subgroup="Tiers",
        min=0,
        danger=True,
    ),
    "strike_days": Spec(
        "customers",
        "How long a strike lasts",
        "days",
        subgroup="Strikes",
        min=7,
        max=365,
        whole=True,
    ),
    "strike_cod_off_days": Spec(
        "customers",
        "Cash off after a second strike",
        "days",
        subgroup="Strikes",
        min=1,
        max=365,
        whole=True,
    ),
    "suki_min_peso_per_point": Spec(
        "customers",
        "Balik Suki pesos per point",
        "money",
        subgroup="Balik Suki",
        min=1,
        danger=True,
    ),
    "suki_max_multiplier": Spec(
        "customers",
        "Balik Suki top multiplier",
        "multiplier",
        subgroup="Balik Suki",
        min=1,
        max=5,
    ),
    "suki_pending_hours": Spec(
        "customers",
        "Points wait before use",
        "hours",
        subgroup="Balik Suki",
        min=0,
        max=168,
        whole=True,
    ),
    "suki_points_expire_days": Spec(
        "customers",
        "Points expire after",
        "days",
        subgroup="Balik Suki",
        min=30,
        max=1095,
        whole=True,
    ),
    "suki_wind_down_days": Spec(
        "customers",
        "Redeem after a shop leaves",
        "days",
        subgroup="Balik Suki",
        min=0,
        max=180,
        whole=True,
    ),
    "senior_pwd_discount_min_percent": Spec(
        "shops",
        "Lowest Senior/PWD discount",
        "percent",
        subgroup="Discounts and reviews",
        min=0,
        max=100,
    ),
    "senior_pwd_discount_percent": Spec(
        "shops",
        "Senior/PWD discount, new shop",
        "percent",
        subgroup="Discounts and reviews",
        min=0,
        max=100,
    ),
    "approval_target_days": Spec(
        "shops",
        "Approval target",
        "days",
        subgroup="Approval and check-in",
        min=1,
        whole=True,
    ),
    "checkin_lead_minutes": Spec(
        "shops",
        "Check-in question appears",
        "minutes",
        subgroup="Approval and check-in",
        min=0,
        whole=True,
    ),
    "checkin_reminder_minutes": Spec(
        "shops",
        "Check-in reminder text",
        "minutes",
        subgroup="Approval and check-in",
        min=0,
        whole=True,
    ),
    "product_photo_max_mb": Spec(
        "shops",
        "Largest product photo",
        "mb",
        subgroup="Profile and photos",
        min=1,
        max=20,
        whole=True,
    ),
    "shop_staff_max": Spec(
        "shops",
        "Managers and staff per shop",
        "number",
        subgroup="Profile and photos",
        min=0,
        max=50,
        whole=True,
    ),
    "shop_min_products": Spec(
        "shops",
        "Products for a complete profile",
        "number",
        subgroup="Profile and photos",
        min=0,
        max=100,
        whole=True,
    ),
    "review_window_days": Spec(
        "shops",
        "Time to review an order",
        "days",
        subgroup="Discounts and reviews",
        min=1,
        max=60,
        whole=True,
    ),
    "review_min_count": Spec(
        "shops",
        "Reviews before a rating shows",
        "number",
        subgroup="Discounts and reviews",
        min=1,
        max=50,
        whole=True,
    ),
    "area_radius_min_km": Spec(
        "shops", "Smallest area radius", "km", subgroup="Areas", min=0.5, max=10
    ),
    "area_radius_max_km": Spec(
        "shops", "Largest area radius", "km", subgroup="Areas", min=5, max=100
    ),
    "document_reminder_days": Spec(
        "shops", "Document expiry reminders", "number_list", subgroup="Documents"
    ),
    "document_grace_days": Spec(
        "shops",
        "Grace after a document expires",
        "days",
        subgroup="Documents",
        min=0,
        max=365,
        whole=True,
    ),
    "first_order_autopause_minutes": Spec(
        "shops",
        "Answer first order before pause",
        "minutes",
        subgroup="Approval and check-in",
        min=0,
        whole=True,
    ),
    "id_photo_max_mb": Spec(
        "shops",
        "Largest ID photo",
        "mb",
        subgroup="Profile and photos",
        min=1,
        whole=True,
    ),
    "otp_expiry_minutes": Spec(
        "signin",
        "Sign-in code valid for",
        "minutes",
        subgroup="Sign-in codes",
        min=1,
        whole=True,
    ),
    "rider_cash_alert": Spec(
        "delivery",
        "Highlight riders holding at least",
        "money",
        subgroup="Rider tools",
        min=0,
    ),
    "admin_idle_minutes": Spec(
        "signin",
        "Sign admins out after no activity for",
        "minutes",
        subgroup="Admin sign-in",
        min=15,
        max=120,
        whole=True,
    ),
    "session_days": Spec(
        "signin",
        "Stay signed in for",
        "days",
        subgroup="Sign-in codes",
        min=1,
        whole=True,
    ),
    "chat_sms_enabled": Spec(
        "signin", "Text about unread chats", "switch", subgroup="Chat texts"
    ),
    "chat_sms_after_minutes": Spec(
        "signin",
        "Text after a chat is unread for",
        "minutes",
        subgroup="Chat texts",
        min=1,
        max=120,
        whole=True,
    ),
    "chat_sms_cooldown_minutes": Spec(
        "signin",
        "One chat text per",
        "minutes",
        subgroup="Chat texts",
        min=5,
        max=1440,
        whole=True,
    ),
    "sms_max_retries": Spec(
        "signin",
        "Retries of a failed text",
        "number",
        subgroup="SMS delivery",
        min=0,
        whole=True,
    ),
    "sms_retry_backoff_seconds": Spec(
        "signin",
        "First retry after",
        "seconds",
        subgroup="SMS delivery",
        min=0,
        whole=True,
    ),
    "sms_retry_backoff_multiplier": Spec(
        "signin",
        "Each retry waits longer by",
        "multiplier",
        subgroup="SMS delivery",
        min=1,
        whole=True,
    ),
    "sms_request_timeout_seconds": Spec(
        "signin",
        "Wait for the SMS provider",
        "seconds",
        subgroup="SMS delivery",
        min=1,
        whole=True,
    ),
    "otp_max_attempts": Spec(
        "signin",
        "Wrong tries before a block",
        "number",
        subgroup="Sign-in codes",
        min=1,
        whole=True,
    ),
    "otp_block_minutes": Spec(
        "signin",
        "Block after too many tries",
        "minutes",
        subgroup="Sign-in codes",
        min=1,
        whole=True,
    ),
    "otp_resend_seconds": Spec(
        "signin",
        "Wait before a new code",
        "seconds",
        subgroup="Sign-in codes",
        min=0,
        whole=True,
    ),
    "proof_photo_keep_days": Spec(
        "data", "Keep pickup photos", "days", min=7, max=3650, whole=True
    ),
    "notification_keep_days": Spec(
        "data", "Keep read notifications", "days", min=1, max=365, whole=True
    ),
    "discount_id_keep_days": Spec(
        "data", "Keep deleted Senior/PWD IDs", "days", min=7, max=365, whole=True
    ),
    "chat_keep_days": Spec(
        "data", "Keep chat messages", "days", min=30, max=730, whole=True
    ),
    "idempotency_key_days": Spec(
        "data", "Remember offline taps", "days", min=1, whole=True
    ),
    "poke_sms_enabled": Spec(
        "shops",
        "Text a shop when poked",
        "switch",
        subgroup="Approval and check-in",
        danger=True,
    ),
    "poke_cooldown_minutes": Spec(
        "shops",
        "Wait between pokes",
        "minutes",
        subgroup="Approval and check-in",
        min=5,
        max=240,
        whole=True,
    ),
}


def _humanize(key: str) -> str:
    words = key.replace("_", " ")
    return words[:1].upper() + words[1:]


def meta(key: str) -> dict:
    """How the admin page shows a setting. A key without a spec still shows,
    under Other, as a text box."""
    spec = SETTINGS.get(key)
    if spec is None:
        return {
            "label": _humanize(key),
            "group": "other",
            "subgroup": "",
            "kind": "text",
            "prefix": "",
            "suffix": "",
            "min": None,
            "max": None,
            "step": None,
            "danger": False,
            "locked": "",
        }
    prefix, suffix = UNITS.get(spec.kind, ("", ""))
    return {
        "label": spec.label,
        "group": spec.group,
        "subgroup": spec.subgroup,
        "kind": spec.kind,
        "prefix": prefix,
        "suffix": suffix,
        "min": spec.min,
        "max": spec.max,
        "step": spec.step,
        "danger": spec.danger,
        "locked": spec.locked,
    }

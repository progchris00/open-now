"""UI7-6: each admin chooses the dashboard's figures (2-6) and cash panel (1-4).

Stored per admin (accounts.AdminPreference), so the choice follows them to any
device. Keys no longer offered are dropped on read; empty falls back to the
defaults.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AdminPreference
from accounts.permissions import IsAdmin

FIGURES = [
    "orders",
    "sales",
    "delivery_minutes",
    "cancelled_share",
    "avg_order_value",
    "open_orders",
    "waiting_for_rider",
    "riders_online",
    "new_customers",
    "repeat_rate",
    "slowest_area",
]
CASH = [
    "cash_with_riders",
    "bills_collected_this_month",
    "bills_due",
    "bills_overdue",
    "payments_to_check",
    "refunds_this_month",
]
DEFAULT_FIGURES = FIGURES[:4]
DEFAULT_CASH = CASH[:3]
LIMITS = {"figures": (2, 6), "cash": (1, 4)}

# UI36-5: what each role sees first when they haven't chosen. Full and Viewer
# keep the general default. A saved choice always wins.
_SUPPORT = {
    "figures": [
        "open_orders",
        "waiting_for_rider",
        "cancelled_share",
        "delivery_minutes",
    ],
    "cash": ["refunds_this_month", "payments_to_check"],
}
ROLE_DEFAULTS: dict[str, dict[str, list[str]]] = {
    "finance": {
        "figures": ["sales", "orders", "avg_order_value", "cancelled_share"],
        "cash": ["payments_to_check", "bills_overdue", "cash_with_riders", "bills_due"],
    },
    "operations": {
        "figures": [
            "waiting_for_rider",
            "open_orders",
            "riders_online",
            "delivery_minutes",
            "slowest_area",
        ],
        "cash": ["cash_with_riders"],
    },
    "support": _SUPPORT,
    "trust": _SUPPORT,
    "onboarding": {
        "figures": ["new_customers", "orders", "riders_online", "open_orders"],
        "cash": ["cash_with_riders"],
    },
}


def defaults_for(user) -> dict[str, list[str]]:
    from accounts.permissions import admin_access

    chosen = ROLE_DEFAULTS.get(admin_access(user))
    if chosen is None:
        return {"figures": list(DEFAULT_FIGURES), "cash": list(DEFAULT_CASH)}
    return {"figures": list(chosen["figures"]), "cash": list(chosen["cash"])}


def _custom_ids(user, panel: str) -> set[str]:
    from accounts.models import AdminFigure

    return {
        f"custom:{pk}"
        for pk in AdminFigure.objects.filter(owner=user, panel=panel).values_list(
            "pk", flat=True
        )
    }


def _clean(
    saved: object, known: list[str] | set[str], default: list[str], low: int
) -> list[str]:
    keys = [k for k in saved if k in known] if isinstance(saved, list) else []
    keys = list(dict.fromkeys(keys))
    return keys if len(keys) >= low else list(default)


def dashboard_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = pref.dashboard if pref else {}
    defaults = defaults_for(user)
    return {
        "figures": _clean(
            saved.get("figures"),
            {*FIGURES, *_custom_ids(user, "figures")},
            defaults["figures"],
            2,
        ),
        "cash": _clean(
            saved.get("cash"),
            {*CASH, *_custom_ids(user, "cash")},
            defaults["cash"],
            1,
        ),
        "defaults": defaults,
    }


class DashboardPreferenceSerializer(serializers.Serializer):
    # UI8-5: a built-in key, or "custom:<id>" for one of this admin's own figures.
    figures = serializers.ListField(child=serializers.CharField(max_length=40))
    cash = serializers.ListField(child=serializers.CharField(max_length=40))

    def validate(self, attrs):
        user = self.context["request"].user
        known = {
            "figures": {*FIGURES, *_custom_ids(user, "figures")},
            "cash": {*CASH, *_custom_ids(user, "cash")},
        }
        for field, (low, high) in LIMITS.items():
            keys = attrs[field]
            if any(k not in known[field] for k in keys):
                raise serializers.ValidationError({field: "Choose from the list."})
            if len(set(keys)) != len(keys):
                raise serializers.ValidationError({field: "Each one only once."})
            if not low <= len(keys) <= high:
                raise serializers.ValidationError({field: f"Choose {low} to {high}."})
        return attrs


class DashboardDefaultsSerializer(serializers.Serializer):
    figures = serializers.ListField(child=serializers.CharField())
    cash = serializers.ListField(child=serializers.CharField())


class DashboardPreferenceReplySerializer(DashboardPreferenceSerializer):
    # UI36-5: this admin's role defaults, for "Reset to default".
    defaults = DashboardDefaultsSerializer(read_only=True)


class DashboardPreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminDashboardPreference",
        responses=DashboardPreferenceReplySerializer,
    )
    def get(self, request):
        return Response(dashboard_for(request.user))

    @extend_schema(
        operation_id="adminSetDashboardPreference",
        request=DashboardPreferenceSerializer,
        responses=DashboardPreferenceReplySerializer,
    )
    def put(self, request):
        body = DashboardPreferenceSerializer(
            data=request.data, context={"request": request}
        )
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {**pref.dashboard, **body.validated_data}
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(dashboard_for(request.user))


# UI8-1: what the top-bar search covers, per admin.
SEARCH_TYPES = ["order", "shop", "rider", "customer", "area", "page", "setting"]


def search_types_for(user) -> list[str]:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("search")
    return _clean(saved, SEARCH_TYPES, SEARCH_TYPES, 1)


class SearchPreferenceSerializer(serializers.Serializer):
    types = serializers.ListField(
        child=serializers.ChoiceField(choices=SEARCH_TYPES), min_length=1
    )


class SearchPreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSearchPreference", responses=SearchPreferenceSerializer
    )
    def get(self, request):
        return Response({"types": search_types_for(request.user)})

    @extend_schema(
        operation_id="adminSetSearchPreference",
        request=SearchPreferenceSerializer,
        responses=SearchPreferenceSerializer,
    )
    def put(self, request):
        body = SearchPreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {
            **pref.dashboard,
            "search": list(dict.fromkeys(body.validated_data["types"])),
        }
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response({"types": search_types_for(request.user)})


# UI11-5: the orders table's columns, per admin (order, and an optional name).
ORDER_COLUMNS = [
    "id",
    "placed",
    "shop",
    "location",
    "customer",
    "status",
    "total",
    "area",
    "payment",
    "rider",
    "items",
    "discount",
    "waiting",
    "delivered_at",
]
DEFAULT_ORDER_COLUMNS = [
    "id",
    "placed",
    "shop",
    "location",
    "customer",
    "status",
    "total",
]


def orders_table_for(user) -> list[dict]:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("orders_table")
    rows = []
    seen: set[str] = set()
    for item in saved if isinstance(saved, list) else []:
        key = item.get("key") if isinstance(item, dict) else None
        if key in ORDER_COLUMNS and key not in seen:
            seen.add(key)
            row = {"key": key}
            if isinstance(item.get("label"), str) and item["label"].strip():
                row["label"] = item["label"].strip()
            rows.append(row)
    if not rows or rows[0]["key"] != "id" or "status" not in seen:
        return [{"key": k} for k in DEFAULT_ORDER_COLUMNS]
    return rows


class OrderColumnSerializer(serializers.Serializer):
    key = serializers.ChoiceField(choices=ORDER_COLUMNS)
    label = serializers.CharField(min_length=2, max_length=24, required=False)


class OrdersTableSerializer(serializers.Serializer):
    columns = OrderColumnSerializer(many=True)

    def validate_columns(self, columns):
        keys = [c["key"] for c in columns]
        if len(set(keys)) != len(keys):
            raise serializers.ValidationError("Each column only once.")
        if not keys or keys[0] != "id":
            raise serializers.ValidationError("Order # stays first.")
        if "status" not in keys:
            raise serializers.ValidationError("Status can't be hidden.")
        return columns


class OrdersTablePreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminOrdersTablePreference", responses=OrdersTableSerializer
    )
    def get(self, request):
        return Response({"columns": orders_table_for(request.user)})

    @extend_schema(
        operation_id="adminSetOrdersTablePreference",
        request=OrdersTableSerializer,
        responses=OrdersTableSerializer,
    )
    def put(self, request):
        body = OrdersTableSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {
            **pref.dashboard,
            "orders_table": [dict(c) for c in body.validated_data["columns"]],
        }
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response({"columns": orders_table_for(request.user)})


# UI13-2: rows per page, per admin: a default, the sizes offered in the pager,
# and a size per table (keyed by a short slug such as "orders").
ROW_SIZES = [5, 10, 15, 20, 25, 50, 100]
DEFAULT_TABLES = {"default": 10, "sizes": [10, 25, 50, 100], "tables": {}}
TABLE_KEY = r"^[a-z0-9-]{1,60}$"


def tables_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("tables")
    if not isinstance(saved, dict):
        return {**DEFAULT_TABLES, "tables": {}}
    raw = saved.get("sizes")
    sizes = sorted({n for n in raw if n in ROW_SIZES}) if isinstance(raw, list) else []
    if not sizes:
        return {**DEFAULT_TABLES, "tables": {}}
    default = saved.get("default")
    if default not in sizes:
        default = sizes[0]
    tables = saved.get("tables") if isinstance(saved.get("tables"), dict) else {}
    return {
        "default": default,
        "sizes": sizes,
        "tables": {
            k: v for k, v in tables.items() if isinstance(k, str) and v in sizes
        },
    }


class TablesPreferenceSerializer(serializers.Serializer):
    default = serializers.ChoiceField(choices=ROW_SIZES)
    sizes = serializers.ListField(
        child=serializers.ChoiceField(choices=ROW_SIZES), min_length=1
    )
    tables = serializers.DictField(
        child=serializers.ChoiceField(choices=ROW_SIZES), required=False
    )

    def validate(self, attrs):
        import re

        sizes = sorted(set(attrs["sizes"]))
        if attrs["default"] not in sizes:
            raise serializers.ValidationError({"default": "Tick the default size too."})
        tables = attrs.get("tables") or {}
        if len(tables) > 40:
            raise serializers.ValidationError({"tables": "Too many tables."})
        for key, size in tables.items():
            if not re.match(TABLE_KEY, key):
                raise serializers.ValidationError({"tables": "Unknown table."})
            if size not in sizes:
                raise serializers.ValidationError(
                    {"tables": "Each table's size must be one of the sizes offered."}
                )
        return {"default": attrs["default"], "sizes": sizes, "tables": tables}


class TablesPreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminTablesPreference", responses=TablesPreferenceSerializer
    )
    def get(self, request):
        return Response(tables_for(request.user))

    @extend_schema(
        operation_id="adminSetTablesPreference",
        request=TablesPreferenceSerializer,
        responses=TablesPreferenceSerializer,
    )
    def put(self, request):
        body = TablesPreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {**pref.dashboard, "tables": body.validated_data}
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(tables_for(request.user))


# UI13-3: which filters show on the Orders page, and in what order. An empty
# list is allowed (only search and the view tabs show).
ORDER_FILTERS = [
    "date",
    "status",
    "area",
    "payment",
    "problem",
    "shop",
    "rider",
    "discount",
    "total",
    "delivered",
]
DEFAULT_ORDER_FILTERS = ORDER_FILTERS[:5]


def orders_filters_for(user) -> list[str]:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("orders_filters")
    if not isinstance(saved, list):
        return list(DEFAULT_ORDER_FILTERS)
    return list(dict.fromkeys(k for k in saved if k in ORDER_FILTERS))


class OrdersFiltersSerializer(serializers.Serializer):
    filters = serializers.ListField(
        child=serializers.ChoiceField(choices=ORDER_FILTERS), allow_empty=True
    )

    def validate_filters(self, filters):
        if len(set(filters)) != len(filters):
            raise serializers.ValidationError("Each filter only once.")
        return filters


class OrdersFiltersPreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminOrdersFiltersPreference", responses=OrdersFiltersSerializer
    )
    def get(self, request):
        return Response({"filters": orders_filters_for(request.user)})

    @extend_schema(
        operation_id="adminSetOrdersFiltersPreference",
        request=OrdersFiltersSerializer,
        responses=OrdersFiltersSerializer,
    )
    def put(self, request):
        body = OrdersFiltersSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {
            **pref.dashboard,
            "orders_filters": body.validated_data["filters"],
        }
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response({"filters": orders_filters_for(request.user)})


# UI15-4: Today's shops, per admin: summary cards, table columns, filters.
TODAY_CARDS = ["open_today", "open_now", "closed_today", "no_answer", "all"]
TODAY_COLUMNS = [
    "shop",
    "checkin",
    "hours",
    "checked_in_at",
    "now",
    "reach",
    "poke",
    "area",
    "barangay",
    "category",
]
DEFAULT_TODAY_COLUMNS = [
    "shop",
    "checkin",
    "hours",
    "checked_in_at",
    "now",
    "reach",
    "poke",
]
TODAY_FILTERS = ["location", "search", "category"]
DEFAULT_TODAY_FILTERS = ["location", "search"]


def shops_today_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("shops_today")
    saved = saved if isinstance(saved, dict) else {}
    cards = _clean(saved.get("cards"), TODAY_CARDS, TODAY_CARDS, 1)
    columns = []
    seen: set[str] = set()
    for item in saved.get("columns") or []:
        key = item.get("key") if isinstance(item, dict) else None
        if key in TODAY_COLUMNS and key not in seen:
            seen.add(key)
            row = {"key": key}
            if isinstance(item.get("label"), str) and item["label"].strip():
                row["label"] = item["label"].strip()
            columns.append(row)
    if not columns or columns[0]["key"] != "shop":
        columns = [{"key": k} for k in DEFAULT_TODAY_COLUMNS]
    raw = saved.get("filters")
    filters = (
        list(dict.fromkeys(k for k in raw if k in TODAY_FILTERS))
        if isinstance(raw, list)
        else list(DEFAULT_TODAY_FILTERS)
    )
    return {"cards": cards, "columns": columns, "filters": filters}


class TodayColumnSerializer(serializers.Serializer):
    key = serializers.ChoiceField(choices=TODAY_COLUMNS)
    label = serializers.CharField(min_length=2, max_length=24, required=False)


class ShopsTodayPreferenceSerializer(serializers.Serializer):
    cards = serializers.ListField(
        child=serializers.ChoiceField(choices=TODAY_CARDS), min_length=1
    )
    columns = TodayColumnSerializer(many=True)
    filters = serializers.ListField(
        child=serializers.ChoiceField(choices=TODAY_FILTERS), allow_empty=True
    )

    def validate(self, attrs):
        keys = [c["key"] for c in attrs["columns"]]
        for field, values in (
            ("cards", attrs["cards"]),
            ("columns", keys),
            ("filters", attrs["filters"]),
        ):
            if len(set(values)) != len(values):
                raise serializers.ValidationError({field: "Each one only once."})
        if not keys or keys[0] != "shop":
            raise serializers.ValidationError({"columns": "Shop stays first."})
        return attrs


class ShopsTodayPreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopsTodayPreference",
        responses=ShopsTodayPreferenceSerializer,
    )
    def get(self, request):
        return Response(shops_today_for(request.user))

    @extend_schema(
        operation_id="adminSetShopsTodayPreference",
        request=ShopsTodayPreferenceSerializer,
        responses=ShopsTodayPreferenceSerializer,
    )
    def put(self, request):
        body = ShopsTodayPreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {
            **pref.dashboard,
            "shops_today": {
                "cards": data["cards"],
                "columns": [dict(c) for c in data["columns"]],
                "filters": data["filters"],
            },
        }
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(shops_today_for(request.user))


# UI15-6: a shop's page, per admin: which figures and periods show.
SHOP_FIGURES = ["sales", "orders", "avg_order_value", "acceptance_rate"]
SHOP_PERIODS = ["today", "yesterday", "week", "month", "last_30"]
DEFAULT_SHOP_PERIODS = ["yesterday", "week", "month"]


def shop_page_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("shop_page")
    saved = saved if isinstance(saved, dict) else {}
    return {
        "figures": _clean(saved.get("figures"), SHOP_FIGURES, SHOP_FIGURES, 1),
        "periods": _clean(saved.get("periods"), SHOP_PERIODS, DEFAULT_SHOP_PERIODS, 1),
    }


class ShopPagePreferenceSerializer(serializers.Serializer):
    figures = serializers.ListField(
        child=serializers.ChoiceField(choices=SHOP_FIGURES), min_length=1
    )
    periods = serializers.ListField(
        child=serializers.ChoiceField(choices=SHOP_PERIODS), min_length=1
    )

    def validate(self, attrs):
        for field in ("figures", "periods"):
            if len(set(attrs[field])) != len(attrs[field]):
                raise serializers.ValidationError({field: "Each one only once."})
        return attrs


class ShopPagePreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopPagePreference", responses=ShopPagePreferenceSerializer
    )
    def get(self, request):
        return Response(shop_page_for(request.user))

    @extend_schema(
        operation_id="adminSetShopPagePreference",
        request=ShopPagePreferenceSerializer,
        responses=ShopPagePreferenceSerializer,
    )
    def put(self, request):
        body = ShopPagePreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {**pref.dashboard, "shop_page": dict(body.validated_data)}
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(shop_page_for(request.user))


# UI15-7: a rider's page, per admin: which figures and periods show.
RIDER_FIGURES = ["deliveries", "earnings", "avg_fee", "offer_acceptance"]


def rider_page_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("rider_page")
    saved = saved if isinstance(saved, dict) else {}
    return {
        "figures": _clean(saved.get("figures"), RIDER_FIGURES, RIDER_FIGURES, 1),
        "periods": _clean(saved.get("periods"), SHOP_PERIODS, DEFAULT_SHOP_PERIODS, 1),
    }


class RiderPagePreferenceSerializer(serializers.Serializer):
    figures = serializers.ListField(
        child=serializers.ChoiceField(choices=RIDER_FIGURES), min_length=1
    )
    periods = serializers.ListField(
        child=serializers.ChoiceField(choices=SHOP_PERIODS), min_length=1
    )

    def validate(self, attrs):
        for field in ("figures", "periods"):
            if len(set(attrs[field])) != len(attrs[field]):
                raise serializers.ValidationError({field: "Each one only once."})
        return attrs


class RiderPagePreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRiderPagePreference", responses=RiderPagePreferenceSerializer
    )
    def get(self, request):
        return Response(rider_page_for(request.user))

    @extend_schema(
        operation_id="adminSetRiderPagePreference",
        request=RiderPagePreferenceSerializer,
        responses=RiderPagePreferenceSerializer,
    )
    def put(self, request):
        body = RiderPagePreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        pref.dashboard = {**pref.dashboard, "rider_page": dict(body.validated_data)}
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(rider_page_for(request.user))


# UI23-5: per-admin page views. View-only (what shows first, which tiles):
# never rules or money logic. Unknown or stale values fall back to defaults.
PAGE_VIEWS: dict[str, dict] = {
    "money": {
        "tiles": (["cash", "payments", "returns", "carry", "today"], 2),
        "list": ["cash", "payments", "returns", "totals"],
    },
    "bills": {
        "tiles": (["billed", "collected", "open", "overdue", "shops"], 2),
        "status": ["auto", "all", "overdue", "open", "paid"],
        "month": ["last_full", "this"],
    },
    "complaints": {
        "tiles": (["open", "old", "week", "took", "blocked"], 2),
        "list": ["open", "resolved", "all"],
        "order": ["oldest", "newest"],
        "show_blocks": bool,
    },
    "reviews": {
        "tiles": (["shop", "rider", "week", "low", "hidden"], 2),
        "list": ["all", "low", "no_reply", "hidden"],
    },
    # UI25-3: the Orders tiles.
    "orders": {
        "tiles": (["today", "needs_rider", "in_progress", "delivered", "ended"], 2),
    },
    "reports": {
        "section": [
            "overview",
            "orders",
            "sales",
            "speed",
            "delivery",
            "customers",
            "money",
            "trust",
            "shops",
        ],
        "range": ["7", "30", "90", "month"],
        "compare": bool,
    },
}
PAGE_DEFAULTS = {
    "money": {"list": "cash"},
    "bills": {"status": "auto", "month": "last_full"},
    "complaints": {"list": "open", "order": "oldest", "show_blocks": True},
    "reviews": {"list": "all"},
    "reports": {"section": "overview", "range": "7", "compare": True},
    "orders": {},
}


def _page_value(page: str, field: str, value):
    rule = PAGE_VIEWS[page][field]
    if isinstance(rule, tuple):
        allowed, least = rule
        kept = _clean(value, allowed, allowed, least)
        return kept
    if rule is bool:
        return value if isinstance(value, bool) else PAGE_DEFAULTS[page][field]
    return value if value in rule else PAGE_DEFAULTS[page][field]


def page_views_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("page_views")
    saved = saved if isinstance(saved, dict) else {}
    out = {}
    for page, fields in PAGE_VIEWS.items():
        mine = saved.get(page)
        mine = mine if isinstance(mine, dict) else {}
        out[page] = {
            field: _page_value(page, field, mine.get(field)) for field in fields
        }
    return out


def _tiles_field(allowed: list[str], least: int):
    return serializers.ListField(
        child=serializers.ChoiceField(choices=allowed), min_length=least
    )


def _page_serializer(page: str) -> type[serializers.Serializer]:
    fields = {}
    for field, rule in PAGE_VIEWS[page].items():
        if isinstance(rule, tuple):
            fields[field] = _tiles_field(*rule)
        elif rule is bool:
            fields[field] = serializers.BooleanField()
        else:
            fields[field] = serializers.ChoiceField(choices=rule)

    def validate(self, attrs):
        tiles = attrs.get("tiles")
        if tiles is not None and len(set(tiles)) != len(tiles):
            raise serializers.ValidationError({"tiles": "Each one only once."})
        return attrs

    name = f"{page.title()}PageViewSerializer"
    return type(name, (serializers.Serializer,), {**fields, "validate": validate})


PAGE_SERIALIZERS = {page: _page_serializer(page) for page in PAGE_VIEWS}
PageViewsSerializer = type(
    "PageViewsSerializer",
    (serializers.Serializer,),
    {page: serializer() for page, serializer in PAGE_SERIALIZERS.items()},
)


class PageViewsView(APIView):
    """GET every page's view for this admin."""

    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminPageViews", responses=PageViewsSerializer)
    def get(self, request):
        return Response(page_views_for(request.user))


class PageViewView(APIView):
    """PUT one page's view (the whole page's choices); answers with all pages."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSetPageView",
        request=PAGE_SERIALIZERS["money"],
        responses=PageViewsSerializer,
        description="The body follows the page: see PAGE_VIEWS in ops/preferences.py.",
    )
    def put(self, request, page: str):
        from django.http import Http404

        if page not in PAGE_SERIALIZERS:
            raise Http404
        body = PAGE_SERIALIZERS[page](data=request.data)
        body.is_valid(raise_exception=True)
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        views = pref.dashboard.get("page_views")
        views = dict(views) if isinstance(views, dict) else {}
        views[page] = dict(body.validated_data)
        pref.dashboard = {**pref.dashboard, "page_views": views}
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(page_views_for(request.user))

"""UI13-4: export the admin Orders list as CSV, XLSX or PDF.

The rows are exactly the Orders page's (same filters, all pages, through
order_browse.filtered); the columns are the admin's own (Settings → Orders
table). Spreadsheet formula cells are escaped, each export is audited, and an
admin may export PER_HOUR times an hour. Long exports are cut at CAPS rows and
the response says so (X-Export-Truncated: <total>).
"""

from __future__ import annotations

import csv
import io
import re
from collections.abc import Callable, Iterable
from datetime import datetime
from decimal import Decimal

from django.core.cache import cache
from django.http import HttpResponse, StreamingHttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from audit.log import record
from orders.models import Order

from .order_browse import PARAMS, filtered
from .preferences import orders_table_for

FORMATS = ("csv", "xlsx", "pdf")
CAPS = {"csv": 50_000, "xlsx": 50_000, "pdf": 2_000}
PER_HOUR = 10
PDF_CELL = 500

LABELS = {
    "id": "Order",
    "placed": "Placed",
    "shop": "Shop",
    "location": "Location",
    "customer": "Customer",
    "status": "Status",
    "total": "Total",
    "area": "Area",
    "payment": "Payment",
    "rider": "Rider",
    "items": "Items",
    "discount": "Senior/PWD",
    "waiting": "Waiting (min)",
    "delivered_at": "Delivered at",
}
FILTER_KEYS = (
    "q",
    "view",
    "status",
    "from",
    "to",
    "area",
    "shop",
    "payment",
    "problem",
    "rider",
    "discount",
    "total_min",
    "total_max",
    "delivered_from",
    "delivered_to",
)
VIEW_WORDS = {
    "needs_rider": "Needs a rider",
    "in_progress": "In progress",
    "delivered": "Delivered",
    "ended": "Cancelled or failed",
}


def _local(moment: datetime | None) -> datetime | None:
    # Spreadsheets have no time zones: Manila wall time, without tzinfo.
    return timezone.localtime(moment).replace(tzinfo=None) if moment else None


def _cell(key: str, order: Order, now: datetime):
    """The typed value of one cell (numbers and dates stay numbers and dates)."""
    if key == "id":
        return order.pk
    if key == "placed":
        return _local(order.created_at)
    if key == "waiting":
        return int((now - order.created_at).total_seconds() // 60)
    if key == "shop":
        return order.shop.name
    if key == "location":
        return ", ".join(p for p in (order.barangay, order.shop.area.name) if p)
    if key == "area":
        return order.shop.area.name
    if key == "customer":
        name = order.customer_name or "No name"
        return f"{name} ({order.customer_mobile})" if order.customer_mobile else name
    if key == "status":
        return order.get_status_display()
    if key == "total":
        return order.total
    if key == "payment":
        return "Online" if order.payment_method == "online" else "Cash"
    if key == "rider":
        rider = order.rider
        return (rider.name or f"Rider {rider.pk}") if rider else ""
    if key == "items":
        return order.items_count
    if key == "discount":
        return "Yes" if order.senior_pwd else "No"
    if key == "delivered_at":
        return _local(order.delivered_at)
    return ""


def _text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M")
    if isinstance(value, Decimal):
        return f"{value:.2f}"
    return str(value)


FORMULA = ("=", "+", "-", "@", "\t", "\r")


def _safe(value):
    """A text cell a spreadsheet would run as a formula gets a leading '."""
    if isinstance(value, str) and value.startswith(FORMULA):
        return "'" + value
    return value


def _filters_in_words(params) -> list[str]:
    from catalog.models import Area, Shop
    from riders.models import Rider

    def names(model, raw: str) -> str:
        pks = [int(v) for v in raw.split(",") if v.isdigit()]
        found = model.objects.filter(pk__in=pks).values_list("name", flat=True)
        return ", ".join(n or "?" for n in found) or raw

    words = []
    get = params.get
    if get("view"):
        words.append(f"View: {VIEW_WORDS.get(get('view'), get('view'))}")
    if get("q"):
        words.append(f"Search: “{get('q')[:80]}”")
    if get("status"):
        labels = dict(Order.Status.choices)
        status_words = ", ".join(labels.get(s, s) for s in get("status").split(","))
        words.append(f"Status: {status_words}")
    if get("from") or get("to"):
        words.append(f"Placed: {get('from') or '…'} to {get('to') or '…'}")
    if get("area"):
        words.append(f"Area: {names(Area, get('area'))}")
    if get("shop"):
        words.append(f"Shop: {names(Shop, get('shop'))}")
    if get("rider"):
        raw = get("rider")
        parts = ["No rider"] if "none" in raw.split(",") else []
        ids = ",".join(v for v in raw.split(",") if v.isdigit())
        if ids:
            parts.append(names(Rider, ids))
        words.append(f"Rider: {', '.join(parts)}")
    if get("payment"):
        words.append(f"Payment: {'Online' if get('payment') == 'online' else 'Cash'}")
    if get("problem") in ("1", "true"):
        words.append("Has a problem")
    if get("discount") in ("1", "0"):
        words.append(f"Senior/PWD: {'Yes' if get('discount') == '1' else 'No'}")
    if get("total_min") or get("total_max"):
        words.append(f"Total: {get('total_min') or '0'} to {get('total_max') or '…'}")
    if get("delivered_from") or get("delivered_to"):
        words.append(
            f"Delivered: {get('delivered_from') or '…'} to {get('delivered_to') or '…'}"
        )
    return words


def _file_name(fmt: str, params) -> str:
    day = timezone.localdate().isoformat()
    main = params.get("view") or params.get("status") or ""
    tag = re.sub(r"[^a-z0-9]+", "-", main.lower()).strip("-")[:30]
    return f"openow-orders-{day}{'-' + tag if tag else ''}.{fmt}"


def _csv(header: list[str], rows: Iterable[list]) -> Iterable[str]:
    buffer = io.StringIO()
    writer = csv.writer(buffer)

    def line(values) -> str:
        buffer.seek(0)
        buffer.truncate(0)
        writer.writerow(values)
        return buffer.getvalue()

    # A BOM so Excel reads UTF-8 (₱, ñ) correctly.
    yield "﻿" + line(header)
    for row in rows:
        yield line([_safe(_text(v)) for v in row])


def _xlsx(header: list[str], rows: Iterable[list], heading: list[str]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    book = Workbook()
    sheet = book.active
    sheet.title = "Orders"
    sheet.append(["Open Now orders"])
    sheet["A1"].font = Font(bold=True, size=14)
    for text in heading:
        sheet.append([text])
    sheet.append([])
    sheet.append(header)
    head_row = sheet.max_row
    for cell in sheet[head_row]:
        cell.font = Font(bold=True)
    sheet.freeze_panes = f"A{head_row + 1}"
    widths = [len(h) for h in header]
    for row in rows:
        out = []
        for i, value in enumerate(row):
            value = _safe(value)
            out.append(value)
            widths[i] = min(40, max(widths[i], len(_text(value))))
        sheet.append(out)
        for i, value in enumerate(out):
            cell = sheet.cell(row=sheet.max_row, column=i + 1)
            if isinstance(value, Decimal):
                cell.number_format = '"₱"#,##0.00'
            elif isinstance(value, datetime):
                cell.number_format = "yyyy-mm-dd hh:mm"
    for i, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(i)].width = width + 2
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def _pdf(header: list[str], rows: Iterable[list], heading: list[str]) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    styles = getSampleStyleSheet()
    small = styles["BodyText"].clone("small", fontSize=8, leading=10)

    def para(text: str) -> Paragraph:
        safe = (
            text[:PDF_CELL]
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
        )
        return Paragraph(safe, small)

    data = [[para(h) for h in header]]
    for row in rows:
        data.append([para(_text(v)) for v in row])
    out = io.BytesIO()
    doc = SimpleDocTemplate(
        out,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=14 * mm,
        title="Open Now orders",
    )

    def footer(canvas, document) -> None:
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.drawRightString(
            document.pagesize[0] - 12 * mm, 8 * mm, f"Page {document.page}"
        )
        canvas.restoreState()

    table = Table(data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2EF")),
                ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#D5DBD7")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story = [Paragraph("Open Now orders", styles["Title"])]
    story += [Paragraph(text, small) for text in heading]
    story += [Spacer(1, 4 * mm), table]
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return out.getvalue()


EXPORT_PARAMS = [
    OpenApiParameter(
        "file", str, OpenApiParameter.QUERY, required=True, enum=list(FORMATS)
    ),
    *[p for p in PARAMS if p.name not in ("page", "page_size")],
]


class OrderExportView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminExportOrders",
        parameters=EXPORT_PARAMS,
        responses={
            (200, "text/csv"): OpenApiTypes.BINARY,
            (
                200,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ): OpenApiTypes.BINARY,
            (200, "application/pdf"): OpenApiTypes.BINARY,
        },
    )
    def get(self, request):
        params = request.query_params
        fmt = params.get("file")
        if fmt not in FORMATS:
            raise ValidationError({"file": "csv, xlsx or pdf."})
        orders, _counts = filtered(params)  # same rules (and 400s) as the table
        key = f"admin-export-rate:{request.user.pk}"
        cache.add(key, 0, 3600)
        if cache.incr(key) > PER_HOUR:
            return Response(
                {"detail": "Too many exports. Try again in an hour."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        total = orders.count()
        cap = CAPS[fmt]
        columns = orders_table_for(request.user)
        header = [c.get("label") or LABELS[c["key"]] for c in columns]
        keys = [c["key"] for c in columns]
        now = timezone.now()

        def rows() -> Iterable[list]:
            for order in orders[:cap].iterator(chunk_size=1000):
                yield [_cell(k, order, now) for k in keys]

        used = {k: params[k] for k in FILTER_KEYS if params.get(k)}
        record(
            who=request.user,
            what="orders.exported",
            target=request.user,
            after={
                "format": fmt,
                "rows": min(total, cap),
                "total": total,
                "filters": used,
            },
        )
        name = _file_name(fmt, params)
        if fmt == "csv":
            response = StreamingHttpResponse(
                _csv(header, rows()), content_type="text/csv; charset=utf-8"
            )
        else:
            stamp = timezone.localtime(now).strftime("%Y-%m-%d %H:%M")
            account = getattr(request.user, "account", None)
            who = (account.name if account else "") or "an admin"
            heading = [f"Exported {stamp} by {who}"]
            words = _filters_in_words(params)
            heading.append(" · ".join(words) if words else "No filters: every order")
            if total > cap:
                heading.append(f"The first {cap:,} of {total:,} orders.")
            build: Callable = _xlsx if fmt == "xlsx" else _pdf
            content_type = (
                "application/pdf"
                if fmt == "pdf"
                else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            )
            response = HttpResponse(
                build(header, rows(), heading), content_type=content_type
            )
        response["Content-Disposition"] = f'attachment; filename="{name}"'
        response["Cache-Control"] = "no-store"
        if total > cap:
            response["X-Export-Truncated"] = str(total)
        return response

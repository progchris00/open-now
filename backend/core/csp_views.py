"""UI30-3: Content-Security-Policy reports from browsers.

Public (browsers send reports without signing in), so it is small and
careful: at most 8 KB, 30 reports a minute per address, and only the
directive, the blocked host and the page path are logged (never query
strings, which can hold codes or tokens).
"""

from __future__ import annotations

import json
import logging
from urllib.parse import urlsplit

from django.core.cache import cache
from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

log = logging.getLogger("openow.csp")
MAX_BYTES = 8 * 1024
PER_MINUTE = 30


def _strip(url: object) -> str:
    text = str(url or "")
    if "://" not in text:
        return text[:40]  # "inline", "eval", "data"
    parts = urlsplit(text)
    return f"{parts.scheme}://{parts.netloc}{parts.path}"[:200]


def _host(url: object) -> str:
    text = str(url or "")
    return urlsplit(text).netloc if "://" in text else text[:40]


def _client(request) -> str:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return forwarded.split(",")[0].strip() or request.META.get("REMOTE_ADDR", "")


def _reports(data: object) -> list[dict]:
    if isinstance(data, dict) and isinstance(data.get("csp-report"), dict):
        r = data["csp-report"]
        return [
            {
                "directive": r.get("effective-directive")
                or r.get("violated-directive"),
                "blocked": r.get("blocked-uri"),
                "page": r.get("document-uri"),
            }
        ]
    if isinstance(data, list):
        return [
            {
                "directive": item["body"].get("effectiveDirective"),
                "blocked": item["body"].get("blockedURL"),
                "page": item["body"].get("documentURL"),
            }
            for item in data[:10]
            if isinstance(item, dict) and isinstance(item.get("body"), dict)
        ]
    return []


@csrf_exempt
@require_POST
def csp_report(request):
    key = f"csp-report:{_client(request)}"
    cache.add(key, 0, timeout=60)
    try:
        count = cache.incr(key)
    except ValueError:
        count = 1
    if count > PER_MINUTE:
        return HttpResponse(status=429)
    if len(request.body) > MAX_BYTES:
        return HttpResponse(status=413)
    try:
        data = json.loads(request.body or b"null")
    except ValueError, UnicodeDecodeError:
        return HttpResponse(status=400)
    for report in _reports(data):
        log.warning(
            "CSP report: %s blocked %s on %s",
            str(report["directive"] or "?")[:40],
            _host(report["blocked"]) or "?",
            urlsplit(_strip(report["page"])).path or "/",
        )
    return HttpResponse(status=204)

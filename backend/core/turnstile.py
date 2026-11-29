"""The invisible Cloudflare Turnstile bot check (S2-02.1).

The web app's widget puts a token in the X-Turnstile-Token header of the
sign-in code request, the order and the service inquiry. @requires_turnstile
on those posts asks Cloudflare's siteverify about it:

- no TURNSTILE_SECRET_KEY (development, tests): the check is skipped; the
  stand-in until the Cloudflare keys are set up;
- a missing or bad token: 400 bot_check;
- Cloudflare unreachable: the request goes through and a warning is
  logged, so an outage never stops sign-in or orders;
- skip(request) true (an order replayed with the same Idempotency-Key,
  whose single-use token was already spent): no check.

Standard library only (urllib); no new dependency.
"""

from __future__ import annotations

import json
import logging
from functools import wraps
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.conf import settings
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import status
from rest_framework.response import Response

logger = logging.getLogger(__name__)

HEADER = "X-Turnstile-Token"
VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
TIMEOUT_SECONDS = 5

TURNSTILE_PARAMETER = OpenApiParameter(
    name=HEADER,
    type=OpenApiTypes.STR,
    location=OpenApiParameter.HEADER,
    required=False,
    description="The Turnstile widget's token (required once the keys are set).",
)


def client_ip(request) -> str:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return forwarded.split(",")[0].strip() or request.META.get("REMOTE_ADDR", "")


def verify(token: str, remote_ip: str) -> bool | None:
    """True or False from Cloudflare; None when it could not be asked."""
    data = urlencode(
        {
            "secret": settings.TURNSTILE_SECRET_KEY,
            "response": token,
            "remoteip": remote_ip,
        }
    ).encode()
    try:
        with urlopen(Request(VERIFY_URL, data=data), timeout=TIMEOUT_SECONDS) as reply:
            return bool(json.loads(reply.read()).get("success"))
    except (URLError, TimeoutError, ValueError) as error:
        logger.warning("Turnstile siteverify could not be reached: %s", error)
        return None


def refused() -> Response:
    return Response(
        {
            "code": "bot_check",
            "detail": (
                "We could not confirm you are not a bot. "
                "Reload the page and try again."
            ),
        },
        status=status.HTTP_400_BAD_REQUEST,
    )


def requires_turnstile(skip=None):
    def decorate(post):
        @wraps(post)
        def wrapper(view, request, *args, **kwargs):
            if not settings.TURNSTILE_SECRET_KEY or (skip and skip(request)):
                return post(view, request, *args, **kwargs)
            token = request.headers.get(HEADER, "").strip()
            if not token:
                return refused()
            if verify(token, client_ip(request)) is False:
                return refused()
            return post(view, request, *args, **kwargs)

        return wrapper

    return decorate

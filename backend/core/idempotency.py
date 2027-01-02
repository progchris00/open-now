"""Idempotency keys for taps that may be sent twice (S4-03.2).

The rider's phone queues actions while offline and replays them later with
an Idempotency-Key header. @idempotent on a view's post():

- no header: the view runs as usual;
- a new key: the view runs and its answer (status and body, anything
  below 500) is stored for this user and key;
- a known key on the same path: the stored answer is returned and the view
  does not run again;
- a known key on another path: 409 key_reused.

Keys live for idempotency_key_days (core.tasks.prune_idempotency_keys).
"""

from __future__ import annotations

from functools import wraps

from django.db import IntegrityError, transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import status
from rest_framework.response import Response

from .models import IdempotencyKey

HEADER = "Idempotency-Key"
MAX_LENGTH = 64

IDEMPOTENCY_PARAMETER = OpenApiParameter(
    name=HEADER,
    type=OpenApiTypes.STR,
    location=OpenApiParameter.HEADER,
    required=False,
    description=(
        "Any unique string (up to 64 characters) for this tap. Sending the "
        "same key again returns the first answer and changes nothing."
    ),
)


def _replay(stored: IdempotencyKey, path: str) -> Response:
    if stored.path != path:
        return Response(
            {
                "code": "key_reused",
                "detail": "This Idempotency-Key was already used for another action.",
            },
            status=status.HTTP_409_CONFLICT,
        )
    return Response(stored.body, status=stored.status_code)


def idempotent(post):
    @wraps(post)
    def wrapper(view, request, *args, **kwargs):
        key = request.headers.get(HEADER, "").strip()
        if not key:
            return post(view, request, *args, **kwargs)
        if len(key) > MAX_LENGTH:
            return Response(
                {
                    "code": "bad_key",
                    "detail": f"{HEADER} is at most {MAX_LENGTH} characters.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        stored = IdempotencyKey.objects.filter(user=request.user, key=key).first()
        if stored is not None:
            return _replay(stored, request.path)

        response = post(view, request, *args, **kwargs)
        if response.status_code >= 500:
            return response
        try:
            with transaction.atomic():
                IdempotencyKey.objects.create(
                    user=request.user,
                    key=key,
                    path=request.path,
                    status_code=response.status_code,
                    body=response.data,
                )
        except IntegrityError:
            # A twin request with the same key finished first: answer like it.
            stored = IdempotencyKey.objects.get(user=request.user, key=key)
            return _replay(stored, request.path)
        return response

    return wrapper

"""UI18-4: GET /api/events, the Server-Sent Events stream (core/events.py).

Served by the separate ASGI "events" service (uvicorn) so a long-lived
connection never holds one of the API's gunicorn threads. Signed-in only.
A comment every 20 seconds keeps proxies and phones from closing it; the
browser reconnects by itself after 5 seconds if it drops.
"""

from __future__ import annotations

from asgiref.sync import sync_to_async
from django.conf import settings
from django.http import HttpResponse, StreamingHttpResponse

from .events import PREFIX, channels_for

HEARTBEAT = 20


async def stream(channels: list[str]):
    import redis.asyncio as redis

    client = redis.Redis.from_url(settings.EVENTS_REDIS_URL)
    pubsub = client.pubsub()
    try:
        await pubsub.subscribe(*(PREFIX + c for c in channels))
        yield b"retry: 5000\n: connected\n\n"
        while True:
            message = await pubsub.get_message(
                ignore_subscribe_messages=True, timeout=HEARTBEAT
            )
            if message is None:
                yield b": keep-alive\n\n"
                continue
            kind = message["data"].decode()[:40]
            yield f"event: {kind}\ndata: {{}}\n\n".encode()
    finally:
        await pubsub.aclose()
        await client.aclose()


async def events(request):
    user = await request.auser()
    if not user.is_authenticated:
        return HttpResponse(status=401)
    channels = await sync_to_async(channels_for)(user)
    response = StreamingHttpResponse(stream(channels), content_type="text/event-stream")
    response["Cache-Control"] = "no-cache, no-transform"
    response["X-Accel-Buffering"] = "no"
    return response

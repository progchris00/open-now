from celery import shared_task


@shared_task(name="core.ping")
def ping() -> str:
    return "pong"


@shared_task(name="core.prune_idempotency_keys")
def prune_idempotency_keys() -> int:
    """Delete idempotency keys older than idempotency_key_days (S4-03.2)."""
    from datetime import timedelta

    from django.utils import timezone

    from settings_store.cache import get_setting

    from .models import IdempotencyKey

    days = int(get_setting("idempotency_key_days"))
    cutoff = timezone.now() - timedelta(days=days)
    deleted, _ = IdempotencyKey.objects.filter(created_at__lt=cutoff).delete()
    return deleted

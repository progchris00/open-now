"""Balik Suki background jobs (T3)."""

from celery import shared_task


@shared_task
def expire_suki_points() -> int:
    """Nightly: points older than suki_points_expire_days expire."""
    from .services import expire_points

    return expire_points()

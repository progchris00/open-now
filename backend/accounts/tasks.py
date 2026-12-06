"""Accounts background jobs."""

from celery import shared_task


@shared_task
def delete_old_discount_ids() -> int:
    """Daily (C8): deleted Senior/PWD IDs past discount_id_keep_days go."""
    from .discount_ids import delete_old_ids

    return delete_old_ids()

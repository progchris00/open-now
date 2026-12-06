"""Accounts background jobs."""

from celery import shared_task


@shared_task
def delete_old_discount_ids() -> int:
    """Daily (C8): deleted Senior/PWD IDs past discount_id_keep_days go."""
    from .discount_ids import delete_old_ids

    return delete_old_ids()


@shared_task
def recompute_tiers() -> int:
    """Nightly (T1): store every customer's tier (strikes expire, windows move)."""
    from .models import Account
    from .tiers import refresh_tier

    count = 0
    for account in Account.objects.filter(role=Account.Role.CUSTOMER).select_related(
        "user"
    ):
        refresh_tier(account.user)
        count += 1
    return count

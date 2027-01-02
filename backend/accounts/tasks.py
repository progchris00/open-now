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


@shared_task
def switch_off_unset_admins() -> int:
    """Daily (UI36-4): admins added in the app who never set up go off."""
    from .admin_invites import switch_off_unset

    return switch_off_unset()


@shared_task
def send_admin_weekly() -> int:
    """Mondays (UI36-8): the week's admin changes, for owners."""
    from .admin_weekly import send_weekly

    return send_weekly()

from celery import shared_task


@shared_task
def delete_old_notifications() -> int:
    """Daily (N1): read notifications past notification_keep_days go."""
    from .services import delete_old

    return delete_old()

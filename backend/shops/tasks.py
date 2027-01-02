from celery import shared_task


@shared_task
def checkin_reminders() -> int:
    """Every few minutes: text shops that open soon and have not answered."""
    from .services import send_checkin_reminders

    return send_checkin_reminders()


@shared_task
def first_order_check(order_id: int) -> bool:
    """first_order_autopause_minutes after a day's first order (S2-07.1)."""
    from .services import missed_first_order

    return missed_first_order(order_id)


@shared_task
def check_document_expiry() -> int:
    """Daily (M6): remind before shop documents expire; pause after grace."""
    from .documents import check_expiry

    return check_expiry()

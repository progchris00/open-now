from datetime import timedelta

from celery import shared_task

from catalog.hours import local_now


@shared_task
def make_monthly_bills() -> int:
    """On the 1st: make every shop's bill for the month before."""
    from .services import create_bills

    first = local_now().date().replace(day=1)
    previous = (first - timedelta(days=1)).replace(day=1)
    return len(create_bills(previous))


@shared_task
def pause_unpaid_stores() -> int:
    """Daily: pause shops with a bill unpaid past its due date."""
    from .services import pause_unpaid

    return len(pause_unpaid())

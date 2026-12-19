"""Give an end-to-end test the SMS code for its order (C3).

`python manage.py e2e_order_code <order id>` sends the order a new code,
exactly like Resend code, and prints it, so a Playwright test can type what
a customer would read from the text. The real confirm endpoint still checks
the code.

It refuses unless DJANGO_DEBUG is on or E2E_SEED_ALLOWED=true (like
e2e_seed), and only for orders placed by test numbers (+63999...), so it
never reveals a real customer's code.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError

from core.management.commands.e2e_seed import allowed
from core.test_numbers import TEST_PREFIX


class Command(BaseCommand):
    help = "Send a test order a new SMS code and print it (end-to-end tests only)."

    def add_arguments(self, parser) -> None:
        parser.add_argument("order_id", type=int)

    def handle(self, *args, order_id: int, **options) -> None:
        if not allowed():
            raise CommandError(
                "e2e_order_code runs only with DJANGO_DEBUG=true or "
                "E2E_SEED_ALLOWED=true."
            )
        from orders import codes
        from orders.models import Order

        order = (
            Order.objects.select_related("customer__account")
            .filter(pk=order_id)
            .first()
        )
        if order is None:
            raise CommandError(f"No order {order_id}.")
        mobile = getattr(getattr(order.customer, "account", None), "mobile", "")
        if not mobile.startswith(TEST_PREFIX):
            raise CommandError("Only orders placed by test numbers.")
        if order.confirmed_at is not None:
            raise CommandError(f"Order {order_id} is already confirmed.")

        code = codes.send_code(order)
        self.stdout.write(code)

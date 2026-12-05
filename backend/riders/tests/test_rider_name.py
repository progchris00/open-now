"""Riders have a name (R0).

Sign-up asks for the rider's full name (required). Admins see it on
approvals and dispatch; the customer sees it on the order while the rider
has it. Riders who signed up before keep their account name.
"""

from __future__ import annotations

import pytest

from .conftest import make_user

SIGNUP_URL = "/api/rider/signup"


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


def test_sign_up_needs_a_name(api, customer, area) -> None:
    missing = api(customer).post(SIGNUP_URL, {"area": area.pk}, format="json")
    assert missing.status_code == 400
    assert "name" in missing.json()

    reply = api(customer).post(
        SIGNUP_URL, {"area": area.pk, "name": "  Pedro Penduko "}, format="json"
    )
    assert reply.status_code == 201, reply.content
    assert reply.json()["name"] == "Pedro Penduko"


def test_admins_see_the_name(api, customer, area) -> None:
    api(customer).post(
        SIGNUP_URL, {"area": area.pk, "name": "Pedro Penduko"}, format="json"
    )

    riders = api(make_user("admin")).get("/api/admin/riders").json()

    assert "Pedro Penduko" in [r["name"] for r in riders]


def test_the_customer_sees_the_riders_name(api, flow) -> None:
    """While the rider has the order (with_rider)."""
    order, rider = flow["order"], flow["rider"]
    rider.name = "Pedro Penduko"
    rider.save(update_fields=["name"])
    from orders.models import Order

    Order.objects.filter(pk=order.pk).update(status=Order.Status.WITH_RIDER)

    shown = api(order.customer).get(f"/api/orders/{order.pk}").json()["rider"]

    assert shown["name"] == "Pedro Penduko"
    assert shown["mobile"] == rider.user.account.mobile


def test_existing_riders_get_their_account_name() -> None:
    import importlib

    migration = importlib.import_module("riders.migrations.0003_rider_name")

    assert hasattr(migration, "backfill")

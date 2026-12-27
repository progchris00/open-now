"""UI58: paused accounts see why (and until when); admins can pause customers."""

import pytest

from catalog.tests.factories import make_user

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def fresh(user):
    """A new user object per request, as in production (no cached account)."""
    from django.contrib.auth import get_user_model

    return get_user_model().objects.get(pk=user.pk)


def test_admin_pauses_a_customer_who_stays_signed_in(api, admin) -> None:
    customer = make_user("customer")
    url = f"/api/admin/customers/{customer.account.pk}/status"
    reply = api(admin).post(
        url, {"status": "paused", "reason": "Too many cancelled orders"}, format="json"
    )
    assert reply.status_code == 200, reply.content
    assert reply.json()["status"] == "paused"
    customer.refresh_from_db()
    assert customer.is_active is True
    me = api(fresh(customer)).get("/api/auth/me").json()
    assert me["status"] == "paused"
    assert me["status_reason"] == "Too many cancelled orders"

    back = api(admin).post(url, {"status": "active", "reason": ""}, format="json")
    assert back.json()["status"] == "active"
    assert api(fresh(customer)).get("/api/auth/me").json()["status_reason"] == ""


def test_pausing_needs_a_reason(api, admin) -> None:
    customer = make_user("customer")
    url = f"/api/admin/customers/{customer.account.pk}/status"
    assert (
        api(admin)
        .post(url, {"status": "paused", "reason": ""}, format="json")
        .status_code
        == 400
    )


def test_paused_customer_has_customer_service(api, admin) -> None:
    customer = make_user("customer")
    paused = api(admin).post(
        f"/api/admin/customers/{customer.account.pk}/status",
        {"status": "paused", "reason": "Check"},
        format="json",
    )
    assert paused.status_code == 200, paused.content
    me = api(fresh(customer)).get("/api/auth/me").json()
    assert me["status"] == "paused", me
    sent = api(fresh(customer)).post(
        "/api/support-chat", {"body": "Why?"}, format="json"
    )
    assert sent.status_code == 201, sent.content
    assert api(fresh(customer)).get("/api/support-chat").status_code == 200


def test_rider_me_says_until_when(api, admin, area) -> None:
    from riders.models import Rider
    from riders.services import set_rider_status

    rider = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", name="Juan"
    )
    set_rider_status(rider, "paused", "Late deliveries", by=admin, hold="2h")
    body = api(rider.user).get("/api/rider/me").json()
    assert body["status"] == "paused"
    assert body["status_reason"] == "Late deliveries"
    assert body["paused_until"]


def test_admin_order_shows_the_customer_status(api, admin, area) -> None:
    from catalog.tests.factories import make_shop
    from ops.tests.test_ops import make_order

    order = make_order(make_shop(area))
    assert (
        api(admin).get(f"/api/admin/orders/{order.pk}").json()["customer_status"]
        == "active"
    )

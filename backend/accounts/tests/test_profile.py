"""C7: the customer's profile.

- PATCH /api/auth/me {name}: 2-80 characters.
- /api/me/addresses (GET, POST) and /api/me/addresses/{id} (PATCH, DELETE):
  at most saved_addresses_max, one default, only your own.
- Changing the number: POST /api/me/mobile/code {mobile} texts a code to the
  new number; POST /api/me/mobile {mobile, code} changes it, only within
  10 minutes of signing in, never to a number another account uses.
- POST /api/me/delete {confirm: "DELETE"}: refused while an order is open;
  name, addresses and preferences go; orders keep "Deleted customer"; the
  number is free for a fresh account and its blocks stay.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_user

ADDRESSES = "/api/me/addresses"


def address(**extra):
    return {
        "label": "home",
        "barangay": "Poblacion",
        "street": "1 Rizal St.",
        "landmark": "Blue gate",
        "latitude": 11.7,
        "longitude": 122.37,
        **extra,
    }


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


def test_edit_name(api, customer) -> None:
    assert (
        api(customer).patch("/api/auth/me", {"name": "A"}, format="json").status_code
        == 400
    )
    reply = api(customer).patch("/api/auth/me", {"name": "Ana Cruz"}, format="json")
    assert reply.status_code == 200, reply.content
    customer.account.refresh_from_db()
    assert customer.account.name == "Ana Cruz"


def test_addresses_with_one_default(api, customer) -> None:
    first = api(customer).post(ADDRESSES, address(is_default=True), format="json")
    assert first.status_code == 201, first.content
    second = api(customer).post(
        ADDRESSES, address(label="work", is_default=True), format="json"
    )
    rows = api(customer).get(ADDRESSES).json()
    defaults = [row["id"] for row in rows if row["is_default"]]
    assert defaults == [second.json()["id"]]


def test_address_limit(api, customer, set_settings) -> None:
    set_settings(saved_addresses_max=2)
    for _ in range(2):
        assert (
            api(customer).post(ADDRESSES, address(), format="json").status_code == 201
        )
    reply = api(customer).post(ADDRESSES, address(), format="json")
    assert reply.status_code == 409
    assert reply.json()["code"] == "address_limit"


def test_addresses_are_private(api, customer) -> None:
    mine = api(customer).post(ADDRESSES, address(), format="json").json()["id"]
    stranger = make_user("customer")
    assert api(stranger).get(ADDRESSES).json() == []
    assert api(stranger).delete(f"{ADDRESSES}/{mine}").status_code == 404
    assert api(customer).delete(f"{ADDRESSES}/{mine}").status_code == 204


def test_change_number_with_a_code(api, customer, sent_sms, mobile) -> None:
    from accounts.models import Account

    Account.objects.filter(pk=customer.account.pk).update(verified_at=timezone.now())
    assert (
        api(customer)
        .post("/api/me/mobile/code", {"mobile": mobile}, format="json")
        .status_code
        == 200
    )
    code = sent_sms[-1]["code"]

    wrong = api(customer).post(
        "/api/me/mobile", {"mobile": mobile, "code": "000000"}, format="json"
    )
    assert wrong.status_code == 400
    reply = api(customer).post(
        "/api/me/mobile", {"mobile": mobile, "code": code}, format="json"
    )
    assert reply.status_code == 200, reply.content
    customer.account.refresh_from_db()
    assert customer.account.mobile == "+63" + mobile[1:]


def test_change_number_needs_a_recent_sign_in(api, customer, sent_sms, mobile) -> None:
    from accounts.models import Account

    Account.objects.filter(pk=customer.account.pk).update(
        verified_at=timezone.now() - timedelta(minutes=11)
    )
    reply = api(customer).post("/api/me/mobile/code", {"mobile": mobile}, format="json")
    assert reply.status_code == 403
    assert reply.json()["code"] == "sign_in_again"


def test_never_to_a_number_in_use(api, customer, sent_sms) -> None:
    from accounts.models import Account

    Account.objects.filter(pk=customer.account.pk).update(verified_at=timezone.now())
    taken = make_user("customer").account.mobile
    reply = api(customer).post("/api/me/mobile/code", {"mobile": taken}, format="json")
    assert reply.status_code == 409


def test_delete_my_account(api, customer, set_settings) -> None:
    from catalog.models import CustomerPreference
    from catalog.tests.factories import make_shop
    from ops.tests.test_ops import make_order
    from orders.models import Order
    from support.models import BlockedNumber

    number = customer.account.mobile
    api(customer).post(ADDRESSES, address(), format="json")
    CustomerPreference.objects.create(user=customer, categories=["food"])
    order = make_order(make_shop(), status="delivered")
    Order.objects.filter(pk=order.pk).update(customer=customer, customer_name="Ana")
    BlockedNumber.objects.create(
        mobile=number, reason="Fake orders", blocked_by=make_user("admin")
    )

    assert (
        api(customer)
        .post("/api/me/delete", {"confirm": "nope"}, format="json")
        .status_code
        == 400
    )
    reply = api(customer).post("/api/me/delete", {"confirm": "DELETE"}, format="json")
    assert reply.status_code == 204, reply.content

    customer.account.refresh_from_db()
    assert customer.account.mobile != number and customer.account.name == ""
    assert not customer.addresses.exists()
    assert not CustomerPreference.objects.filter(user=customer).exists()
    assert Order.objects.get(pk=order.pk).customer_name == "Deleted customer"
    assert BlockedNumber.objects.filter(mobile=number).exists()


def test_no_delete_while_an_order_is_open(api, customer) -> None:
    from catalog.tests.factories import make_shop
    from ops.tests.test_ops import make_order
    from orders.models import Order

    order = make_order(make_shop(), status="accepted")
    Order.objects.filter(pk=order.pk).update(customer=customer)
    reply = api(customer).post("/api/me/delete", {"confirm": "DELETE"}, format="json")
    assert reply.status_code == 409
    assert reply.json()["code"] == "order_open"

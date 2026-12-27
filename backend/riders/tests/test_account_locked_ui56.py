"""UI56: a disabled account sees why. Admins can disable a customer with a
reason; riders and shops carry the reason of their latest status change."""

import pytest

from catalog.tests.factories import make_shop, make_user

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def status_url(account_id: int) -> str:
    return f"/api/admin/customers/{account_id}/status"


def test_admin_disables_a_customer_with_a_reason(api, admin) -> None:
    from audit.models import AuditLog

    customer = make_user("customer")
    response = api(admin).post(
        status_url(customer.account.pk),
        {"active": False, "reason": "Repeated fake orders"},
        format="json",
    )
    assert response.status_code == 200, response.content
    assert response.json() == {
        "id": customer.account.pk,
        "status": "disabled",
        "active": False,
        "reason": "Repeated fake orders",
    }
    customer.account.refresh_from_db()
    customer.refresh_from_db()
    assert customer.account.status == "disabled"
    assert customer.account.disabled_reason == "Repeated fake orders"
    assert customer.is_active is False
    assert AuditLog.objects.filter(
        what="customer.disabled", target_id=str(customer.account.pk)
    ).exists()

    back = api(admin).post(
        status_url(customer.account.pk), {"active": True, "reason": ""}, format="json"
    )
    assert back.json()["active"] is True
    customer.account.refresh_from_db()
    assert customer.account.status == "active"
    assert customer.account.disabled_reason == ""


def test_disabling_needs_a_reason(api, admin) -> None:
    customer = make_user("customer")
    response = api(admin).post(
        status_url(customer.account.pk), {"active": False, "reason": " "}, format="json"
    )
    assert response.status_code == 400


def test_only_customers_can_be_disabled_here(api, admin) -> None:
    rider = make_user("rider")
    other_admin = make_user("admin")
    for user in (rider, other_admin):
        response = api(admin).post(
            status_url(user.account.pk), {"active": False, "reason": "x"}, format="json"
        )
        assert response.status_code == 404


def test_signing_in_to_a_disabled_account_gives_the_reason(
    api, set_settings, monkeypatch
) -> None:
    from accounts import services
    from accounts.models import Account

    sent: list[dict] = []
    monkeypatch.setattr(services, "queue_sms", lambda **kw: sent.append(kw))
    customer = make_user("customer")
    Account.objects.filter(pk=customer.account.pk).update(
        status="disabled", disabled_reason="Unpaid orders"
    )
    local = "0" + customer.account.mobile[3:]
    api().post("/api/auth/code", {"mobile": local}, format="json")
    response = api().post(
        "/api/auth/verify", {"mobile": local, "code": sent[-1]["code"]}, format="json"
    )
    assert response.status_code == 403
    assert response.json()["code"] == "account_disabled"
    assert response.json()["reason"] == "Unpaid orders"


def test_rider_me_carries_the_disable_reason(api, admin, area) -> None:
    from riders.models import Rider
    from riders.services import set_rider_status

    rider = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", name="Juan"
    )
    assert api(rider.user).get("/api/rider/me").json()["status_reason"] == ""
    set_rider_status(rider, "disabled", "Kept cash from orders", by=admin)
    body = api(rider.user).get("/api/rider/me").json()
    assert body["status"] == "disabled"
    assert body["status_reason"] == "Kept cash from orders"


def test_merchant_shop_carries_the_disable_reason(api, admin, area) -> None:
    from shops.services import set_shop_status

    shop = make_shop(area)
    set_shop_status(shop, "disabled", "Sold expired goods", by=admin)
    body = api(shop.owner).get("/api/merchant/shop").json()
    assert body["status"] == "disabled"
    assert body["status_reason"] == "Sold expired goods"


def test_admin_order_shows_the_customer_account(api, admin, area) -> None:
    from ops.tests.test_ops import make_order

    order = make_order(make_shop(area))
    account = order.customer.account
    body = api(admin).get(f"/api/admin/orders/{order.pk}").json()
    assert body["customer_id"] == account.pk
    assert body["customer_disabled"] is False

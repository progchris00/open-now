"""A6: the admin creates staff accounts for a shop.

- ShopMember(shop, user, role owner | manager | staff, active). Every shop
  has an owner member. A person belongs to one shop at a time.
- POST /api/admin/shops/{id}/staff {mobile, name, role}: creates the account
  if the number has none and texts an invite. No password is created: staff
  sign in with their own number and SMS code. At most shop_staff_max.
- PATCH /api/admin/shops/{id}/staff/{member} {active, role} (admin).
- GET /api/merchant/staff and POST /api/merchant/staff/{member}/disable
  (owner only): disabling works on the very next request.
- What each role may do: staff run orders, check-in and sold out; managers
  also edit products and hours; only the owner changes owner things.
- Members can't order from their shop; a rider who works at a shop is never
  offered that shop's orders.
"""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user

STAFF = "/api/admin/shops/{}/staff"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


@pytest.fixture
def shop(area, food):
    return make_shop(area, food)


@pytest.fixture
def invites(monkeypatch):
    sent: list[dict] = []
    from shops import staff

    monkeypatch.setattr(staff, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


def add(api, admin, shop, mobile="09171112222", role="staff", name="Ana"):
    return api(admin).post(
        STAFF.format(shop.pk),
        {"mobile": mobile, "name": name, "role": role},
        format="json",
    )


def test_every_shop_has_its_owner_as_a_member(shop) -> None:
    from catalog.models import ShopMember

    member = ShopMember.objects.get(shop=shop, user=shop.owner)
    assert member.role == "owner" and member.active


def test_admin_adds_staff_with_a_new_account_and_an_invite(
    api, admin, shop, invites
) -> None:
    from accounts.models import Account
    from audit.models import AuditLog

    reply = add(api, admin, shop)

    assert reply.status_code == 201, reply.content
    account = Account.objects.get(mobile="+639171112222")
    assert account.name == "Ana"
    assert not account.user.has_usable_password()
    assert reply.json()["role"] == "staff"
    assert len(invites) == 1 and shop.name in invites[0]["message"]
    assert AuditLog.objects.filter(what="shop.staff_added").exists()


def test_staff_limit(api, admin, shop, set_settings, invites) -> None:
    set_settings(shop_staff_max=1)
    assert add(api, admin, shop, "09171112222").status_code == 201
    reply = add(api, admin, shop, "09171113333")
    assert reply.status_code == 409
    assert reply.json()["code"] == "staff_limit"


def test_one_shop_at_a_time(api, admin, shop, area, food, invites) -> None:
    other = make_shop(area, food)
    assert add(api, admin, shop).status_code == 201
    reply = add(api, admin, other)
    assert reply.status_code == 409
    assert reply.json()["code"] == "already_staff"


def test_only_admins_add_staff(api, shop) -> None:
    assert add(api, shop.owner, shop).status_code == 403


def test_staff_runs_orders_but_not_owner_things(api, admin, shop, invites) -> None:
    from accounts.models import Account

    add(api, admin, shop)
    staff = Account.objects.get(mobile="+639171112222").user

    assert api(staff).get("/api/merchant/orders").status_code == 200
    assert api(staff).get("/api/merchant/shop").status_code == 200
    assert api(staff).get("/api/merchant/products").status_code == 200
    # Products and hours are for managers; the bill and staff for the owner.
    created = api(staff).post("/api/merchant/products", {}, format="json")
    assert created.status_code == 403
    assert api(staff).get("/api/merchant/bills").status_code == 403
    assert api(staff).get("/api/merchant/staff").status_code == 403


def test_owner_sees_and_disables_staff_at_once(api, admin, shop, invites) -> None:
    from accounts.models import Account

    member_id = add(api, admin, shop).json()["id"]
    staff = Account.objects.get(mobile="+639171112222").user
    listed = api(shop.owner).get("/api/merchant/staff").json()
    assert any(row["id"] == member_id and row["name"] == "Ana" for row in listed)

    reply = api(shop.owner).post(f"/api/merchant/staff/{member_id}/disable")
    assert reply.status_code == 200, reply.content
    assert api(staff).get("/api/merchant/orders").status_code == 403


def test_owner_cannot_disable_another_shops_staff(
    api, admin, shop, area, food, invites
) -> None:
    other = make_shop(area, food)
    member_id = add(api, admin, other).json()["id"]
    reply = api(shop.owner).post(f"/api/merchant/staff/{member_id}/disable")
    assert reply.status_code == 404


def test_me_tells_the_shop_role(api, admin, shop, invites) -> None:
    from accounts.models import Account

    add(api, admin, shop, role="manager")
    manager = Account.objects.get(mobile="+639171112222").user
    me = api(manager).get("/api/auth/me").json()
    assert me["shop_role"] == "manager"
    assert api(shop.owner).get("/api/auth/me").json()["shop_role"] == "owner"


def test_staff_cannot_order_from_their_shop(api, admin, shop, invites) -> None:
    from decimal import Decimal

    from accounts.models import Account
    from catalog.tests.factories import make_product
    from orders.services import CartLine, PlacementError, place_order

    add(api, admin, shop)
    staff = Account.objects.get(mobile="+639171112222").user
    product = make_product(shop, "Adobo", "100.00")
    with pytest.raises(PlacementError):
        place_order(
            customer=staff,
            lines=[CartLine(product_id=product.pk, quantity=1)],
            distance_km=Decimal("0"),
            bill=Decimal("500"),
            payment_method="cod",
            idempotency_key="staff-own-shop",
        )

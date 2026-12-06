"""Q1: every action marked R (confirm with reason) needs a reason on the
server too, not only in the dialog."""

from __future__ import annotations

import pytest


@pytest.fixture
def admin(set_settings):
    from catalog.tests.factories import make_user

    return make_user("admin")


def blank(api, user, url, **extra):
    return api(user).post(url, {"reason": "", **extra}, format="json").status_code


def test_merchant_reject_and_undo(api, place, merchant) -> None:
    order, _ = place()
    assert blank(api, merchant, f"/api/merchant/orders/{order.pk}/reject") == 400
    assert blank(api, merchant, f"/api/merchant/orders/{order.pk}/undo") == 400


def test_customer_cancel(api, place, customer) -> None:
    from uuid import uuid4

    from accounts.models import Account

    Account.objects.get_or_create(
        user=customer, defaults={"mobile": "+639" + str(uuid4().int)[:9]}
    )
    order, _ = place()
    assert blank(api, customer, f"/api/orders/{order.pk}/cancel") == 400


def test_admin_status_changes(api, admin, shop) -> None:
    from catalog.tests.factories import make_user
    from riders.models import Rider

    assert (
        blank(api, admin, f"/api/admin/shops/{shop.pk}/status", status="paused") == 400
    )
    rider_user = make_user("rider")
    rider = Rider.objects.filter(user=rider_user).first()
    if rider is not None:
        url = f"/api/admin/riders/{rider.pk}/status"
        assert blank(api, admin, url, status="paused") == 400
    assert blank(api, admin, f"/api/admin/areas/{shop.area_id}/pause") == 400


def test_admin_block_number(api, admin) -> None:
    reply = api(admin).post(
        "/api/admin/blocks", {"mobile": "09171234567", "reason": ""}, format="json"
    )
    assert reply.status_code == 400

"""C8: every checkout field is required, and the Senior/PWD discount needs an ID.

- The API refuses an order without a pin (field "pin").
- senior_pwd needs discount_id: one of the customer's own saved IDs that is
  not rejected or deleted. The order keeps a link to it.
- POST /api/me/discount-ids (multipart kind, name_on_id, photo, consent);
  consent must be true. GET lists them; DELETE hides it from the customer.
- The shop sees the ID of its own order (GET /api/merchant/orders/{id}/discount-id)
  until 7 days after the order ends; never another shop's.
- Rejecting with "Senior/PWD ID not valid" marks the ID rejected. Three
  rejected IDs on one account make the discount unavailable.
- delete_old_ids(): a deleted ID's photo goes once no order used it within
  discount_id_keep_days.
"""

from __future__ import annotations

import io
from datetime import timedelta
from uuid import uuid4

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from .test_order_api import ORDERS_URL, at_shop, details, lines
from .test_order_api import signed_in as signed_in  # noqa: F401

IDS = "/api/me/discount-ids"
NOT_VALID = "Senior/PWD ID not valid"


def photo() -> SimpleUploadedFile:
    buffer = io.BytesIO()
    Image.new("RGB", (400, 260), "white").save(buffer, "JPEG")
    return SimpleUploadedFile("id.jpg", buffer.getvalue(), content_type="image/jpeg")


def upload(api, user, **extra):
    body = {
        "kind": "senior",
        "name_on_id": "Lola Cruz",
        "photo": photo(),
        "consent": "true",
    }
    body.update(extra)
    return api(user).post(IDS, body, format="multipart")


def order(api, user, menu, **body):
    payload = {
        "lines": lines(menu),
        **details(),
        "pin": at_shop(menu),
        "bill": "1000.00",
        "senior_pwd": False,
        **body,
    }
    return api(user).post(
        ORDERS_URL, payload, format="json", HTTP_IDEMPOTENCY_KEY=uuid4().hex
    )


@pytest.fixture
def saved_id(api, signed_in):
    reply = upload(api, signed_in)
    assert reply.status_code == 201, reply.content
    return reply.json()["id"]


def test_the_pin_is_required(api, signed_in, menu) -> None:
    payload = {"lines": lines(menu), **details(), "bill": "1000.00"}
    reply = api(signed_in).post(
        ORDERS_URL, payload, format="json", HTTP_IDEMPOTENCY_KEY=uuid4().hex
    )
    assert reply.status_code == 400
    assert "pin" in reply.json()


def test_consent_is_required(api, signed_in) -> None:
    assert upload(api, signed_in, consent="false").status_code == 400


def test_discount_needs_an_id(api, signed_in, menu) -> None:
    reply = order(api, signed_in, menu, senior_pwd=True)
    assert reply.status_code == 400
    assert reply.json()["field"] == "discount_id"


def test_discount_with_a_saved_id(api, signed_in, menu, saved_id) -> None:
    from orders.models import Order

    reply = order(api, signed_in, menu, senior_pwd=True, discount_id=saved_id)
    assert reply.status_code == 201, reply.content
    assert Order.objects.get(pk=reply.json()["id"]).discount_id_used_id == saved_id


def test_never_someone_elses_id(api, signed_in, menu, saved_id) -> None:
    from catalog.tests.factories import make_user

    stranger = make_user("customer")
    reply = order(api, stranger, menu, senior_pwd=True, discount_id=saved_id)
    assert reply.status_code == 400


def test_the_shop_sees_the_id_for_a_week(api, signed_in, menu, saved_id) -> None:
    from catalog.tests.factories import make_shop
    from orders.models import Order

    placed = order(api, signed_in, menu, senior_pwd=True, discount_id=saved_id).json()
    Order.objects.filter(pk=placed["id"]).update(confirmed_at=timezone.now())
    shop_owner = menu["adobo"].shop.owner
    url = f"/api/merchant/orders/{placed['id']}/discount-id"
    assert api(shop_owner).get(url).status_code == 200
    assert api(make_shop(name="Elsewhere").owner).get(url).status_code == 404

    from orders.models import OrderStatusHistory

    Order.objects.filter(pk=placed["id"]).update(status="delivered")
    OrderStatusHistory.objects.create(order_id=placed["id"], status="delivered")
    OrderStatusHistory.objects.filter(order_id=placed["id"]).update(
        changed_at=timezone.now() - timedelta(days=8)
    )
    assert api(shop_owner).get(url).status_code == 404


def test_rejecting_as_not_valid_marks_the_id(api, signed_in, menu, saved_id) -> None:
    from accounts.models import DiscountId
    from orders.models import Order
    from orders.transitions import transition

    placed = order(api, signed_in, menu, senior_pwd=True, discount_id=saved_id).json()
    Order.objects.filter(pk=placed["id"]).update(confirmed_at=timezone.now())
    transition(
        order_id=placed["id"],
        to="rejected",
        by=menu["adobo"].shop.owner,
        reason=NOT_VALID,
    )
    assert DiscountId.objects.get(pk=saved_id).status == "rejected"
    again = order(api, signed_in, menu, senior_pwd=True, discount_id=saved_id)
    assert again.status_code == 400


def test_three_rejected_ids_stop_the_discount(api, signed_in, menu) -> None:
    from accounts.models import DiscountId

    for _ in range(3):
        DiscountId.objects.filter(pk=upload(api, signed_in).json()["id"]).update(
            status="rejected"
        )
    fresh = upload(api, signed_in)
    assert fresh.status_code == 409
    assert fresh.json()["code"] == "discount_under_review"


def test_deleted_ids_are_removed_after_the_keep_days(
    api, signed_in, set_settings, saved_id
) -> None:
    from accounts.discount_ids import delete_old_ids
    from accounts.models import DiscountId

    set_settings(discount_id_keep_days=30)
    assert api(signed_in).delete(f"{IDS}/{saved_id}").status_code == 204
    assert api(signed_in).get(IDS).json() == []
    DiscountId.objects.filter(pk=saved_id).update(
        deleted_at=timezone.now() - timedelta(days=31)
    )
    assert delete_old_ids() == 1
    assert not DiscountId.objects.filter(pk=saved_id).exists()


def test_consent_is_recorded(saved_id) -> None:
    """Z2 (RA 10173): when the customer agreed to share the ID is kept."""
    from accounts.models import DiscountId

    assert DiscountId.objects.get(pk=saved_id).consented_at is not None

"""P1: online payment to the shop's own QR. Openow never holds the money.

- catalog.PaymentQr: owner only, an SMS code to upload, shown to customers
  only after an admin approves it; the old approved QR stays until then.
- Online is allowed only with an approved QR and online_payment_enabled.
- Order of steps: placed and confirmed -> the shop accepts -> the customer
  pays (reference required, unique per shop and provider) -> the shop taps
  "Payment received" -> only then Preparing.
- Not paid within online_pay_minutes -> cancelled for free.
- Amounts: online pays total - delivery fee (the rider collects the fee at
  the door); with the shop's own rider online pays the full total. The
  rider's pickup payment is 0 for online orders.
- A paid order cancelled or rejected becomes refund_due; the shop enters the
  refund reference; overdue (refund_due_hours) pauses the shop.
- "Not received" holds the order and opens a complaint.
"""

from __future__ import annotations

import io
from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

QR = "/api/merchant/payment-qrs"


def qr_png() -> SimpleUploadedFile:
    buffer = io.BytesIO()
    Image.new("L", (300, 300), 255).save(buffer, "PNG")
    return SimpleUploadedFile("qr.png", buffer.getvalue(), content_type="image/png")


def approved_qr(shop, provider="gcash"):
    from catalog.models import PaymentQr

    row = PaymentQr(
        shop=shop,
        provider=provider,
        account_name="Lola Cruz",
        number_last4="1234",
        status="approved",
    )
    row.image.save("qr.png", qr_png(), save=False)
    row.save()
    return row


@pytest.fixture
def online(set_settings, shop, customer):
    from uuid import uuid4

    from accounts.models import Account

    set_settings(
        online_payment_enabled=True,
        online_pay_minutes=15,
        open_orders_new=5,
        open_orders_regular=5,
    )
    # The sample customer signs in like a real one (CanOrder needs an account).
    Account.objects.get_or_create(
        user=customer, defaults={"mobile": "+639" + str(uuid4().int)[:9]}
    )
    approved_qr(shop)
    return shop


def accepted(api, merchant, place, **extra):
    order, _ = place(payment_method="online", **extra)
    reply = api(merchant).post(f"/api/merchant/orders/{order.pk}/accept")
    assert reply.status_code == 200, reply.content
    order.refresh_from_db()
    return order


def pay(api, order, reference="REF123"):
    return api(order.customer).post(
        f"/api/orders/{order.pk}/pay", {"reference": reference}, format="multipart"
    )


# --- QR codes -----------------------------------------------------------------


def test_upload_needs_the_owners_sms_code(api, merchant, sent_sms) -> None:
    body = {"provider": "gcash", "account_name": "Lola", "number_last4": "1234"}
    refused = api(merchant).post(QR, {**body, "image": qr_png(), "code": "000000"})
    assert refused.status_code == 400
    assert api(merchant).post(f"{QR}/code").status_code == 200
    code = sent_sms[-1]["code"]
    reply = api(merchant).post(QR, {**body, "image": qr_png(), "code": code})
    assert reply.status_code == 201, reply.content
    assert reply.json()["status"] == "pending"


def test_staff_cannot_upload(api, shop, set_settings) -> None:
    from catalog.tests.factories import make_user
    from shops.staff import add_staff

    staff = make_user("merchant")
    add_staff(
        shop, mobile=staff.account.mobile, name="Staff", role="staff", by=shop.owner
    )
    assert api(staff).post(f"{QR}/code").status_code == 403


def test_the_old_qr_stays_until_approval(api, online, set_settings) -> None:
    from catalog.models import PaymentQr
    from catalog.tests.factories import make_user

    old = PaymentQr.objects.get(shop=online)
    new = PaymentQr(shop=online, provider="gcash", account_name="X", number_last4="9")
    new.image.save("n.png", qr_png(), save=False)
    new.save()
    from orders.payments import live_qrs

    assert [row.pk for row in live_qrs(online)] == [old.pk]
    admin = make_user("admin")
    reply = api(admin).post(
        f"/api/admin/payment-qrs/{new.pk}/review", {"approve": True}, format="json"
    )
    assert reply.status_code == 200, reply.content
    assert [row.pk for row in live_qrs(online)] == [new.pk]


# --- Choosing the method ---------------------------------------------------------


def test_online_needs_an_approved_qr(place, set_settings) -> None:
    from orders.services import PlacementError

    set_settings(online_payment_enabled=True)
    with pytest.raises(PlacementError):
        place(payment_method="online")


def test_the_kill_switch(place, online, set_settings) -> None:
    from orders.services import PlacementError

    set_settings(online_payment_enabled=False)
    with pytest.raises(PlacementError):
        place(payment_method="online")


def test_online_amount_is_without_the_delivery_fee(place, online) -> None:
    order, _ = place(payment_method="online")
    assert order.online_amount == order.total - order.delivery_fee
    assert order.payment_status == "unpaid"


def test_own_rider_shops_take_the_full_total(place, online) -> None:
    online.uses_own_rider = True
    online.save(update_fields=["uses_own_rider"])
    order, _ = place(payment_method="online")
    assert order.online_amount == order.total


# --- The steps -------------------------------------------------------------------


def test_cannot_pay_before_the_shop_accepts(api, place, online) -> None:
    order, _ = place(payment_method="online")
    assert pay(api, order).status_code == 409


def test_accept_pay_confirm_then_prepare(api, merchant, place, online) -> None:
    order = accepted(api, merchant, place)
    prepare = f"/api/merchant/orders/{order.pk}/preparing"
    assert api(merchant).post(prepare).status_code == 409

    assert pay(api, order).status_code == 200
    order.refresh_from_db()
    assert order.payment_status == "awaiting_confirmation"
    assert api(merchant).post(prepare).status_code == 409

    received = f"/api/merchant/orders/{order.pk}/payment-received"
    assert api(merchant).post(received).status_code == 200
    order.refresh_from_db()
    assert order.payment_status == "paid"
    assert api(merchant).post(prepare).status_code == 200


def test_reference_is_unique_per_shop(api, merchant, place, online) -> None:
    first = accepted(api, merchant, place)
    second = accepted(api, merchant, place)
    assert pay(api, first, "SAME1").status_code == 200
    reply = pay(api, second, "SAME1")
    assert reply.status_code == 409
    assert reply.json()["code"] == "reference_used"


def test_not_paid_in_time_is_cancelled(api, merchant, place, online) -> None:
    from orders.models import Order
    from orders.payments import cancel_unpaid

    order = accepted(api, merchant, place)
    Order.objects.filter(pk=order.pk).update(
        payment_due_at=timezone.now() - timedelta(minutes=1)
    )
    assert cancel_unpaid() == 1
    assert Order.objects.get(pk=order.pk).status == "cancelled"


def test_rider_pays_nothing_at_pickup_for_online(api, merchant, place, online) -> None:
    from riders.dispatch import door_amount, pickup_amount

    order = accepted(api, merchant, place)
    assert pickup_amount(order) == Decimal("0")
    assert door_amount(order) == order.delivery_fee


def test_cash_orders_are_unchanged(place) -> None:
    from riders.dispatch import door_amount, pickup_amount

    order, _ = place()
    assert pickup_amount(order) == order.total - order.delivery_fee
    assert door_amount(order) == order.total


# --- Refunds and disputes --------------------------------------------------------


def paid(api, merchant, place):
    order = accepted(api, merchant, place)
    pay(api, order, reference=f"R{order.pk}")
    api(merchant).post(f"/api/merchant/orders/{order.pk}/payment-received")
    order.refresh_from_db()
    return order


def test_cancelling_a_paid_order_needs_a_refund(api, merchant, place, online) -> None:
    from orders.models import Order
    from orders.transitions import transition

    order = paid(api, merchant, place)
    transition(order_id=order.pk, to="cancelled", by=merchant, reason="No rider")
    order.refresh_from_db()
    assert order.payment_status == "refund_due" and order.refund_due_at

    url = f"/api/merchant/orders/{order.pk}/refund"
    assert api(merchant).post(url, {"reference": ""}, format="json").status_code == 400
    assert (
        api(merchant).post(url, {"reference": "RF9"}, format="json").status_code == 200
    )
    assert Order.objects.get(pk=order.pk).payment_status == "refunded"


def test_overdue_refund_pauses_the_shop(api, merchant, place, online) -> None:
    from orders.models import Order
    from orders.payments import check_refunds
    from orders.transitions import transition

    order = paid(api, merchant, place)
    transition(order_id=order.pk, to="cancelled", by=merchant, reason="No rider")
    Order.objects.filter(pk=order.pk).update(
        refund_due_at=timezone.now() - timedelta(minutes=1)
    )
    assert check_refunds() == 1
    online.refresh_from_db()
    assert online.status == "paused"


def test_not_received_holds_and_opens_a_complaint(api, merchant, place, online) -> None:
    from support.models import Complaint

    order = accepted(api, merchant, place)
    pay(api, order, reference="NOPE1")
    url = f"/api/merchant/orders/{order.pk}/payment-not-received"
    assert api(merchant).post(url).status_code == 200
    order.refresh_from_db()
    assert order.payment_status == "disputed"
    complaint = Complaint.objects.get(order=order)
    assert "NOPE1" in complaint.details

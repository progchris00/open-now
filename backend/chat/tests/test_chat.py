"""L1: live chat between a customer and a shop.

- POST /api/chat/conversations {shop_id, order_id?}: signed-in customers
  open (or get back) a conversation with a shop, or about their own order.
- GET/POST /api/chat/conversations/{id}/messages (?after=<id>): only the
  customer and the shop's active members; others get 404. The shop side shows
  the shop name, never the staff member.
- An order chat is writable until 24 h after the order ends, then read-only.
- 20 messages a minute per person (429). A blocked customer can't write to
  that shop. Report flags it; admins read only reported conversations or ones
  with a complaint, and every read is audited.
- Unread messages text the other side after chat_sms_after_minutes, at most
  once per chat_sms_cooldown_minutes, only with chat_sms_enabled.
- Messages are deleted after chat_keep_days unless a complaint is open.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user

START = "/api/chat/conversations"


def messages(conversation_id: int) -> str:
    return f"{START}/{conversation_id}/messages"


@pytest.fixture
def shop(set_settings):
    return make_shop(name="Lola's Kitchen")


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


@pytest.fixture
def chat(api, shop, customer):
    reply = api(customer).post(START, {"shop_id": shop.pk}, format="json")
    assert reply.status_code in (200, 201), reply.content
    return reply.json()["id"]


def send(api, user, chat_id, body="Hello"):
    return api(user).post(messages(chat_id), {"body": body}, format="json")


def test_customer_and_shop_talk(api, shop, customer, chat) -> None:
    assert send(api, customer, chat, "Open later?").status_code == 201
    assert send(api, shop.owner, chat, "Until 9 pm").status_code == 201
    rows = api(customer).get(messages(chat)).json()["messages"]
    assert [(row["side"], row["body"]) for row in rows] == [
        ("customer", "Open later?"),
        ("shop", "Until 9 pm"),
    ]
    assert rows[1]["sender_name"] == "Lola's Kitchen"


def test_reopening_returns_the_same_conversation(api, shop, customer, chat) -> None:
    again = api(customer).post(START, {"shop_id": shop.pk}, format="json").json()
    assert again["id"] == chat


def test_after_gives_only_newer(api, customer, chat) -> None:
    first = send(api, customer, chat, "one").json()["id"]
    send(api, customer, chat, "two")
    rows = api(customer).get(messages(chat), {"after": first}).json()["messages"]
    assert [row["body"] for row in rows] == ["two"]


def test_strangers_get_404(api, customer, chat) -> None:
    other_shop = make_shop(name="Other")
    assert api(other_shop.owner).get(messages(chat)).status_code == 404
    assert api(make_user("customer")).get(messages(chat)).status_code == 404
    assert api().post(START, {"shop_id": 1}, format="json").status_code == 403


def test_staff_can_reply(api, shop, customer, chat) -> None:
    from shops.staff import add_staff

    staff = make_user("merchant")
    add_staff(
        shop, mobile=staff.account.mobile, name="Staff", role="staff", by=shop.owner
    )
    assert send(api, staff, chat, "Yes po").status_code == 201
    inbox = api(staff).get("/api/merchant/chat").json()
    assert inbox[0]["id"] == chat


def test_order_chat_closes_a_day_after_the_order_ends(api, shop, customer) -> None:
    from ops.tests.test_ops import make_order
    from orders.models import Order, OrderStatusHistory

    order = make_order(shop, status="delivered")
    Order.objects.filter(pk=order.pk).update(customer=customer)
    OrderStatusHistory.objects.create(order=order, status="delivered")
    chat_id = (
        api(customer)
        .post(START, {"shop_id": shop.pk, "order_id": order.pk}, format="json")
        .json()["id"]
    )
    assert send(api, customer, chat_id).status_code == 201
    OrderStatusHistory.objects.filter(order=order).update(
        changed_at=timezone.now() - timedelta(hours=25)
    )
    reply = send(api, customer, chat_id)
    assert reply.status_code == 409
    assert api(customer).get(messages(chat_id)).json()["can_write"] is False


def test_not_someone_elses_order(api, shop, customer) -> None:
    from ops.tests.test_ops import make_order

    order = make_order(shop)
    reply = api(customer).post(
        START, {"shop_id": shop.pk, "order_id": order.pk}, format="json"
    )
    assert reply.status_code == 404


def test_rate_limit(api, customer, chat) -> None:
    for _ in range(20):
        assert send(api, customer, chat).status_code == 201
    assert send(api, customer, chat).status_code == 429


def test_block(api, shop, customer, chat) -> None:
    url = f"/api/merchant/chat/{chat}/block"
    assert api(shop.owner).post(url, {"reason": ""}, format="json").status_code == 400
    assert (
        api(shop.owner).post(url, {"reason": "Rude"}, format="json").status_code == 200
    )
    assert send(api, customer, chat).status_code == 403
    assert (
        api(customer).post(START, {"shop_id": shop.pk}, format="json").status_code
        == 403
    )


def test_admins_read_only_reported_chats(api, customer, chat) -> None:
    from audit.models import AuditLog

    admin = make_user("admin")
    url = f"/api/admin/chat/{chat}/messages"
    assert api(admin).get(url).status_code == 404
    report = f"{START}/{chat}/report"
    assert (
        api(customer).post(report, {"reason": "Scam QR"}, format="json").status_code
        == 200
    )
    assert api(admin).get(url).status_code == 200
    assert AuditLog.objects.filter(what="chat.read_by_admin").exists()


def test_unread_texts_once_per_cooldown(
    api, shop, customer, chat, set_settings, sent_sms
) -> None:
    from chat.models import Message
    from chat.services import text_unread

    set_settings(
        chat_sms_enabled=True, chat_sms_after_minutes=5, chat_sms_cooldown_minutes=60
    )
    send(api, customer, chat, "Hello?")
    assert text_unread() == 0
    Message.objects.filter(conversation_id=chat).update(
        created_at=timezone.now() - timedelta(minutes=6)
    )
    assert text_unread() == 1
    send(api, customer, chat, "Still there?")
    Message.objects.filter(conversation_id=chat).update(
        created_at=timezone.now() - timedelta(minutes=6)
    )
    assert text_unread() == 0
    set_settings(chat_sms_enabled=False)
    assert text_unread() == 0


def test_old_messages_are_deleted(api, customer, chat, set_settings) -> None:
    from chat.models import Message
    from chat.services import delete_old

    set_settings(chat_keep_days=180)
    send(api, customer, chat, "old")
    Message.objects.filter(conversation_id=chat).update(
        created_at=timezone.now() - timedelta(days=181)
    )
    assert delete_old() == 1

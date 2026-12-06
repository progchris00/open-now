"""N1: notifications in the app.

- Notification(user, kind, title, body, link, event_key, created_at, read_at).
- Every text Openow sends to someone with an account also becomes a
  notification (sign-in and order codes never do); once per event.
- GET /api/notifications (newest first, ?before=<id> for the next page),
  GET /api/notifications/unread-count, POST /api/notifications/{id}/read,
  POST /api/notifications/read-all. Only your own.
- Read notifications are deleted after notification_keep_days.
"""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone

from catalog.tests.factories import make_user

LIST = "/api/notifications"


def test_a_text_becomes_a_notification_once(set_settings) -> None:
    from notifications.models import Notification
    from notifications.services import from_sms

    user = make_user("merchant")
    mobile = user.account.mobile
    for _ in range(2):
        from_sms(
            to=mobile,
            message="Openow: new order #12. Accept within 5 min.",
            event_key="order:12:new",
            template="order_new",
        )

    rows = Notification.objects.filter(user=user)
    assert rows.count() == 1
    note = rows.get()
    assert "new order #12" in note.body
    assert note.link == "/merchant/orders"
    assert note.kind == "order_new"


def test_codes_never_become_notifications(set_settings) -> None:
    from notifications.models import Notification
    from notifications.services import from_sms

    user = make_user("customer")
    from_sms(
        to=user.account.mobile,
        message="Your code is 123456",
        event_key="order_code:5:1",
        template="order_code",
    )
    assert not Notification.objects.filter(user=user).exists()


def test_unknown_numbers_are_ignored(set_settings) -> None:
    from notifications.models import Notification
    from notifications.services import from_sms

    from_sms(to="+639990000000", message="x", event_key="k", template="t")
    assert not Notification.objects.exists()


def test_customers_link_to_their_order(set_settings) -> None:
    from notifications.services import notify

    user = make_user("customer")
    note = notify(user, kind="order_status", title="Order", body="Ready", order_id=7)
    assert note.link == "/orders/7"


def test_list_count_and_read(api, set_settings) -> None:
    from notifications.services import notify

    user = make_user("customer")
    other = make_user("customer")
    first = notify(user, kind="x", title="One", body="")
    notify(user, kind="x", title="Two", body="")
    notify(other, kind="x", title="Not yours", body="")

    rows = api(user).get(LIST).json()
    assert [row["title"] for row in rows["results"]] == ["Two", "One"]
    assert api(user).get(f"{LIST}/unread-count").json() == {"unread": 2}

    assert api(user).post(f"{LIST}/{first.pk}/read").status_code == 200
    assert api(user).get(f"{LIST}/unread-count").json() == {"unread": 1}
    assert api(user).post(f"{LIST}/read-all").status_code == 200
    assert api(user).get(f"{LIST}/unread-count").json() == {"unread": 0}


def test_only_your_own(api, set_settings) -> None:
    from notifications.services import notify

    mine = notify(make_user("customer"), kind="x", title="Mine", body="")
    stranger = make_user("customer")
    assert api(stranger).post(f"{LIST}/{mine.pk}/read").status_code == 404
    assert api().get(LIST).status_code == 403


def test_paging_with_before(api, set_settings) -> None:
    from notifications.services import notify

    user = make_user("customer")
    notes = [notify(user, kind="x", title=str(n), body="") for n in range(25)]
    page = api(user).get(LIST).json()
    assert (
        len(page["results"]) == 20 and page["next_before"] == page["results"][-1]["id"]
    )
    rest = api(user).get(LIST, {"before": page["next_before"]}).json()
    assert len(rest["results"]) == 5 and rest["next_before"] is None
    assert rest["results"][-1]["id"] == notes[0].pk


def test_old_read_notifications_are_deleted(set_settings) -> None:
    from notifications.models import Notification
    from notifications.services import delete_old, notify

    set_settings(notification_keep_days=60)
    user = make_user("customer")
    old = notify(user, kind="x", title="Old", body="")
    unread_old = notify(user, kind="x", title="Unread", body="")
    Notification.objects.filter(pk__in=[old.pk, unread_old.pk]).update(
        created_at=timezone.now() - timedelta(days=61)
    )
    Notification.objects.filter(pk=old.pk).update(read_at=timezone.now())

    assert delete_old() == 1
    assert list(Notification.objects.values_list("title", flat=True)) == ["Unread"]


def test_a_document_review_notifies_the_owner(set_settings) -> None:
    from catalog.models import ShopDocument
    from catalog.tests.factories import make_shop
    from notifications.models import Notification
    from shops.documents import review_document

    shop = make_shop(status="pending")
    doc = ShopDocument.objects.create(shop=shop, kind="dti", file="x.jpg")
    review_document(doc, approve=False, reason="Blurry", by=make_user("admin"))

    note = Notification.objects.get(user=shop.owner)
    assert "Blurry" in note.body and note.link == "/merchant/profile#documents"

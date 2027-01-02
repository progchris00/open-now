"""UI39-2: notifications carry a group (offers, orders, money, support,
account) worked out from their kind, and the list filters by group and by
unread on the server, so paging stays right."""

from __future__ import annotations

from django.utils import timezone

from catalog.tests.factories import make_user

LIST = "/api/notifications"


def _make(user, kind: str, read: bool = False):
    from notifications.models import Notification

    return Notification.objects.create(
        user=user,
        kind=kind,
        title=kind,
        read_at=timezone.now() if read else None,
    )


def test_each_row_has_a_group(api, set_settings) -> None:
    from notifications.services import group_of

    assert group_of("offer") == "offers"
    assert group_of("order") == "orders"
    assert group_of("bill") == "money"
    assert group_of("payment_alert") == "money"
    assert group_of("rider_settle_cash") == "money"
    assert group_of("support_message") == "support"
    assert group_of("inquiry") == "support"
    assert group_of("rider_hold_ended") == "account"
    user = make_user("rider")
    _make(user, "offer")
    rows = api(user).get(LIST).json()["results"]
    assert rows[0]["group"] == "offers"


def test_filter_by_group_and_unread(api, set_settings) -> None:
    user = make_user("rider")
    offer = _make(user, "offer")
    _make(user, "order", read=True)
    money = _make(user, "bill")
    other = _make(user, "rider_hold_ended", read=True)
    client = api(user)
    ids = lambda **q: {r["id"] for r in client.get(LIST, q).json()["results"]}  # noqa: E731
    assert ids(group="offers") == {offer.pk}
    assert ids(group="money") == {money.pk}
    assert ids(group="account") == {other.pk}
    assert ids(unread="1") == {offer.pk, money.pk}
    assert ids(group="account", unread="1") == set()
    # Unknown groups are ignored rather than hiding everything.
    assert len(ids(group="nope")) == 4

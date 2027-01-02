"""UI23-2: reviews filters, true count and summary."""

from __future__ import annotations

import pytest

from catalog.tests.factories import make_shop, make_user

URL = "/api/admin/reviews"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def review(shop, stars, rider=None, comment="", reply="", hidden=False):
    from reviews.models import Review
    from reviews.tests.test_reviews import make_order as delivered

    return Review.objects.create(
        order=delivered(shop, make_user("customer")),
        shop_rating=stars,
        rider_rating=rider,
        comment=comment,
        shop_reply=reply,
        hidden=hidden,
        hidden_reason="Spam" if hidden else "",
    )


def test_filters_and_count(api, admin) -> None:
    lola = make_shop(name="Lola UI23")
    kape = make_shop(name="Kape UI23")
    low = review(lola, 1, comment="cold food")
    review(lola, 5, reply="Salamat!")
    review(kape, 4)
    review(kape, 2, hidden=True)
    client = api(admin)

    def ids(**query):
        page = client.get(URL, query).json()
        return {r["id"] for r in page["results"]}, page["count"]

    assert ids(show="low")[0] >= {low.pk}
    rows, count = ids(show="low", q="lola")
    assert rows == {low.pk} and count == 1
    assert ids(stars=4, q="kape")[1] == 1
    no_reply, _ = ids(show="no_reply", q="lola")
    assert no_reply == {low.pk}
    hidden, _ = ids(show="hidden", q="kape")
    assert len(hidden) == 1
    assert ids(q="cold")[0] == {low.pk}
    assert ids(show="all", q="ui23")[1] == 3  # hidden is its own list


def test_summary(api, admin) -> None:
    shop = make_shop(name="Avg UI23")
    review(shop, 5, rider=4)
    review(shop, 1)
    review(shop, 3, hidden=True)
    data = api(admin).get(f"{URL}/summary").json()
    assert data["low"] >= 1 and data["hidden"] >= 1 and data["week"] >= 2
    assert data["shop_average"] is not None and data["rider_average"] is not None
    assert set(data["by_stars"]) == {"1", "2", "3", "4", "5"}
    assert data["no_reply"] >= 2


def test_summary_admins_only(api, set_settings) -> None:
    assert api(make_user("customer")).get(f"{URL}/summary").status_code == 403

"""C6: the welcome survey and "Recommended for you".

- GET/PUT /api/me/preferences: categories (live category slugs), order_for,
  times, budget. GET also says ask (show the survey?) and lists the options.
- POST /api/me/preferences/skip: asked again at most survey_max_prompts.
- GET /api/shops?area=&for_me=1 marks up to 8 shops recommended, each with a
  reason. The full list keeps exactly the same shops in the same order.
- catalog.recommend: chosen categories, open now, chosen times, budget, and
  past orders (after 3 delivered orders they weigh more than the survey).
"""

from __future__ import annotations

import pytest

from .factories import food_category, make_area, make_product, make_shop, make_user

PREFS = "/api/me/preferences"


@pytest.fixture
def bakery():
    from catalog.models import Category

    category, _ = Category.objects.get_or_create(
        slug="bakery", defaults={"name": "Bakery", "kind": Category.Kind.DELIVERY}
    )
    return category


@pytest.fixture
def town(set_settings):
    return make_area()


def test_new_customers_are_asked(api, set_settings, bakery) -> None:
    user = make_user("customer")
    body = api(user).get(PREFS).json()
    assert body["ask"] is True
    assert "bakery" in [row["slug"] for row in body["options"]["categories"]]


def test_saving_answers_stops_the_survey(api, set_settings, bakery) -> None:
    user = make_user("customer")
    reply = api(user).put(
        PREFS,
        {
            "categories": ["bakery"],
            "order_for": "family",
            "times": ["breakfast"],
            "budget": "under_200",
        },
        format="json",
    )
    assert reply.status_code == 200, reply.content
    body = api(user).get(PREFS).json()
    assert body["ask"] is False and body["categories"] == ["bakery"]


def test_unknown_categories_are_refused_or_ignored(api, set_settings, bakery) -> None:
    from catalog.models import Category

    user = make_user("customer")
    reply = api(user).put(PREFS, {"categories": ["nope"]}, format="json")
    assert reply.status_code == 400
    api(user).put(PREFS, {"categories": ["bakery"]}, format="json")
    Category.objects.filter(slug="bakery").delete()
    assert api(user).get(PREFS).json()["categories"] == []


def test_skipping_asks_at_most_twice(api, set_settings, bakery) -> None:
    set_settings(survey_max_prompts=2)
    user = make_user("customer")
    api(user).post(f"{PREFS}/skip")
    assert api(user).get(PREFS).json()["ask"] is True
    api(user).post(f"{PREFS}/skip")
    assert api(user).get(PREFS).json()["ask"] is False


def test_guests_have_no_preferences(api) -> None:
    assert api().get(PREFS).status_code == 403


def test_every_shop_is_still_listed(api, town, bakery) -> None:
    make_shop(town, food_category(), name="Carinderia")
    make_shop(town, bakery, name="Pandesal Place")
    user = make_user("customer")
    api(user).put(PREFS, {"categories": ["bakery"]}, format="json")

    plain = api(user).get("/api/shops", {"area": town.pk}).json()["shops"]
    mine = api(user).get("/api/shops", {"area": town.pk, "for_me": 1}).json()["shops"]

    assert [row["id"] for row in plain] == [row["id"] for row in mine]
    picked = {row["name"]: row for row in mine}
    assert picked["Pandesal Place"]["recommended"] is True
    assert picked["Pandesal Place"]["reason"] == "Because you chose Bakery"
    assert picked["Carinderia"]["recommended"] is False


def test_guests_get_the_normal_list(api, town, bakery) -> None:
    make_shop(town, bakery)
    rows = api().get("/api/shops", {"area": town.pk, "for_me": 1}).json()["shops"]
    assert all(row["recommended"] is False for row in rows)


def test_history_weighs_more_after_three_orders(set_settings, town, bakery) -> None:
    from catalog.models import CustomerPreference
    from catalog.recommend import score
    from catalog.services import list_area_shops
    from ops.tests.test_ops import make_order

    user = make_user("customer")
    regular = make_shop(town, food_category(), name="Regular")
    make_product(regular, "Adobo", "100.00")
    chosen = make_shop(town, bakery, name="Chosen")
    CustomerPreference.objects.create(user=user, categories=["bakery"])
    from orders.models import Order

    for _ in range(3):
        order = make_order(regular, status="delivered")
        Order.objects.filter(pk=order.pk).update(customer=user)

    rows = {row.shop.name: row for row in list_area_shops(town)}
    regular_score, regular_reason = score(user, rows["Regular"])
    chosen_score, _ = score(user, rows["Chosen"])
    assert regular_score > chosen_score
    assert regular_reason == "You ordered here before"

"""Customer searches shops, products and services by category (S1-12.1).

GET /api/search?area=&q=&category= (public):
- shops whose name or description matches, and available products of
  approved shops whose name matches, within the area;
- close spellings match (pg_trgm word similarity), so "pansit" finds
  "Pancit Canton";
- category= (a slug) keeps only that category; with no q it lists the
  category's shops;
- closed shops still show, marked not orderable;
- nothing private (owner number, ID photo).
"""

from __future__ import annotations

import pytest

from .conftest import make_shop
from .factories import make_area, make_product


@pytest.fixture
def town(set_settings):
    return make_area()


def search(api, area, **params):
    query = "&".join(f"{k}={v}" for k, v in {"area": area.pk, **params}.items())
    return api().get(f"/api/search?{query}")


def test_search_matches_close_spelling(api, town) -> None:
    shop = make_shop(town, name="Lola's Carinderia")
    make_product(shop, "Pancit Canton", "80.00")
    make_product(shop, "Halo-halo", "60.00")

    response = search(api, town, q="pansit")

    assert response.status_code == 200, response.content
    products = [item["name"] for item in response.json()["products"]]
    assert products == ["Pancit Canton"]
    assert response.json()["products"][0]["shop_name"] == "Lola's Carinderia"


def test_matches_shop_names(api, town) -> None:
    make_shop(town, name="Bakeshop ni Nena")
    make_shop(town, name="Hardware Store")

    shops = [s["name"] for s in search(api, town, q="bakeshop").json()["shops"]]

    assert shops == ["Bakeshop ni Nena"]


def test_filter_by_category(api, town) -> None:
    from catalog.models import Category

    pharmacy, _ = Category.objects.get_or_create(
        slug="pharmacy", defaults={"name": "Pharmacy", "kind": "delivery"}
    )
    make_shop(town, name="Botika Uno", category=pharmacy)
    make_shop(town, name="Carinderia Dos")

    body = search(api, town, category="pharmacy").json()

    assert [s["name"] for s in body["shops"]] == ["Botika Uno"]


def test_other_areas_and_unapproved_shops_are_left_out(api, town) -> None:
    make_shop(make_area(), name="Pancit House")
    hidden = make_shop(town, name="Pancit Place", status="pending")
    make_product(hidden, "Pancit Bihon")

    body = search(api, town, q="pancit").json()

    assert body == {"shops": [], "products": []}


def test_unavailable_and_archived_products_are_left_out(api, town) -> None:
    shop = make_shop(town)
    make_product(shop, "Pancit Molo", available=False)
    make_product(shop, "Pancit Habhab", archived=True)

    assert search(api, town, q="pancit").json()["products"] == []


def test_closed_shops_show_but_cannot_order(api, town) -> None:
    make_shop(town, name="Night Pancitan", hours=None)

    shop = search(api, town, q="pancitan").json()["shops"][0]

    assert shop["is_open"] is False and shop["can_order"] is False


def test_nothing_private(api, town) -> None:
    make_shop(town, name="Pancit Corner")

    text = search(api, town, q="pancit").content.decode()

    assert "+639" not in text and "id_photo" not in text


def test_needs_an_area(api, set_settings) -> None:
    assert api().get("/api/search?q=pancit").status_code == 400


@pytest.mark.django_db
def test_search_is_in_the_contract() -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/search"]["GET"] is not None

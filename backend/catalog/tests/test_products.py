"""Merchant manages products and options; customers see the shop page (S2-04.1).

Rules:
- GET /api/shops/{id} is public: an approved shop with its products and
  options. Archived products are hidden; unavailable ones are listed as
  sold out. Pending, paused and disabled shops are 404.
- /api/merchant/shop and /api/merchant/products* are for the signed-in
  merchant and only ever touch the merchant's own shop; another shop's
  product answers 404, the same as a missing one.
- A price is never negative, and an option never makes the price negative.
- Deleting a product that was never ordered removes it; one that was
  ordered is archived instead, so past orders keep their item.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from .conftest import make_product, make_shop, make_user

PRODUCTS_URL = "/api/merchant/products"


def product_url(product_id: int) -> str:
    return f"{PRODUCTS_URL}/{product_id}"


@pytest.fixture
def merchant(set_settings):
    return make_user("merchant")


@pytest.fixture
def shop(merchant, area, food):
    return make_shop(area, food, owner=merchant, name="Lola's Kitchen")


def new_product(**extra) -> dict:
    return {
        "name": "Chicken adobo",
        "price": "250.00",
        "section": "Mains",
        "description": "With rice",
        "options": [
            {"name": "Extra rice", "price_change": "20.00"},
            {"name": "Small", "price_change": "-50.00"},
        ],
        **extra,
    }


# --- Public shop page ------------------------------------------------------------


def test_shop_page_lists_products_and_options(api, shop) -> None:
    from catalog.models import ProductOption

    adobo = make_product(shop, "Adobo", "250.00", section="Mains")
    ProductOption.objects.create(product=adobo, name="Extra rice", price_change=20)
    make_product(shop, "Halo-halo", "95.00", section="Desserts", available=False)
    make_product(shop, "Old dish", "10.00", archived=True)

    response = api().get(f"/api/shops/{shop.pk}")

    assert response.status_code == 200, response.content
    body = response.json()
    assert body["name"] == "Lola's Kitchen"
    assert body["is_open"] is True and body["can_order"] is True
    products = {p["name"]: p for p in body["products"]}
    assert set(products) == {"Adobo", "Halo-halo"}
    assert products["Adobo"]["options"] == [
        {
            "id": products["Adobo"]["options"][0]["id"],
            "name": "Extra rice",
            "price_change": "20.00",
        }
    ]
    assert products["Halo-halo"]["available"] is False
    assert "owner" not in response.content.decode()


@pytest.mark.parametrize("status", ["pending", "paused", "disabled"])
def test_unlisted_shop_page_is_404(api, area, food, status) -> None:
    shop = make_shop(area, food, status=status)

    assert api().get(f"/api/shops/{shop.pk}").status_code == 404


def test_closed_shop_page_cannot_take_orders(api, area, food) -> None:
    shop = make_shop(area, food, hours=None)

    body = api().get(f"/api/shops/{shop.pk}").json()
    assert body["is_open"] is False and body["can_order"] is False


# --- Merchant shop ------------------------------------------------------------------


def test_merchant_reads_own_shop(api, merchant, shop) -> None:
    response = api(merchant).get("/api/merchant/shop")

    assert response.status_code == 200
    assert response.json()["id"] == shop.pk
    assert response.json()["status"] == "approved"


def test_merchant_without_shop_gets_404(api, merchant) -> None:
    assert api(merchant).get("/api/merchant/shop").status_code == 404


@pytest.mark.parametrize("role", ["customer", "rider"])
def test_other_roles_cannot_use_merchant_api(api, set_settings, role) -> None:
    client = api(make_user(role))

    assert client.get("/api/merchant/shop").status_code == 403
    assert client.get(PRODUCTS_URL).status_code == 403


def test_anonymous_cannot_use_merchant_api(api, set_settings) -> None:
    assert api().get(PRODUCTS_URL).status_code == 403


# --- Merchant products --------------------------------------------------------------


def test_create_product_with_options(api, merchant, shop) -> None:
    from catalog.models import Product

    response = api(merchant).post(PRODUCTS_URL, new_product(), format="json")

    assert response.status_code == 201, response.content
    product = Product.objects.get(pk=response.json()["id"])
    assert product.shop == shop
    assert product.price == Decimal("250.00")
    assert [o.name for o in product.options.all()] == ["Extra rice", "Small"]
    assert response.json()["available"] is True


def test_list_own_products_only(api, merchant, shop, area, food) -> None:
    make_product(shop, "Mine")
    make_product(make_shop(area, food), "Theirs")

    names = [p["name"] for p in api(merchant).get(PRODUCTS_URL).json()]
    assert names == ["Mine"]


def test_update_product_replaces_options(api, merchant, shop) -> None:
    created = api(merchant).post(PRODUCTS_URL, new_product(), format="json").json()

    response = api(merchant).patch(
        product_url(created["id"]),
        {"price": "260.00", "options": [{"name": "Spicy", "price_change": "0.00"}]},
        format="json",
    )

    assert response.status_code == 200, response.content
    assert response.json()["price"] == "260.00"
    assert [o["name"] for o in response.json()["options"]] == ["Spicy"]


def test_mark_product_sold_out(api, merchant, shop) -> None:
    product = make_product(shop)

    response = api(merchant).patch(
        product_url(product.pk), {"available": False}, format="json"
    )

    assert response.status_code == 200
    product.refresh_from_db()
    assert product.available is False


def test_other_shops_product_is_404(api, merchant, shop, area, food) -> None:
    theirs = make_product(make_shop(area, food))

    client = api(merchant)
    assert (
        client.patch(
            product_url(theirs.pk), {"price": "1.00"}, format="json"
        ).status_code
        == 404
    )
    assert client.delete(product_url(theirs.pk)).status_code == 404


@pytest.mark.parametrize(
    "change",
    [{"price": "-1.00"}, {"options": [{"name": "Tiny", "price_change": "-300.00"}]}],
)
def test_price_never_negative(api, merchant, shop, change) -> None:
    response = api(merchant).post(PRODUCTS_URL, new_product(**change), format="json")

    assert response.status_code == 400


def test_name_required(api, merchant, shop) -> None:
    response = api(merchant).post(PRODUCTS_URL, new_product(name=""), format="json")

    assert response.status_code == 400


def test_pending_shop_can_prepare_products(api, merchant, area, food) -> None:
    make_shop(area, food, owner=merchant, status="pending")

    response = api(merchant).post(PRODUCTS_URL, new_product(), format="json")
    assert response.status_code == 201


def test_delete_never_ordered_product(api, merchant, shop) -> None:
    from catalog.models import Product

    product = make_product(shop)

    assert api(merchant).delete(product_url(product.pk)).status_code == 204
    assert not Product.objects.filter(pk=product.pk).exists()


def test_delete_ordered_product_archives_it(api, merchant, shop) -> None:
    from catalog.models import Product
    from catalog.services import delete_product

    product = make_product(shop)
    Product.objects.filter(pk=product.pk).update()  # unchanged
    monkey_ordered = {"called": False}

    def ordered(p) -> bool:
        monkey_ordered["called"] = True
        return True

    delete_product(product, was_ordered=ordered)

    product.refresh_from_db()
    assert monkey_ordered["called"] and product.archived is True
    assert product.pk not in [p["id"] for p in api(merchant).get(PRODUCTS_URL).json()]


def test_product_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/shops/{id}"]["GET"] is not None
    assert schema["/api/merchant/shop"]["GET"] is not None
    assert schema[PRODUCTS_URL]["POST"] is not None
    assert schema["/api/merchant/products/{id}"]["PATCH"] is not None

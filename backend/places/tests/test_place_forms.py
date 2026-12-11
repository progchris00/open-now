"""UI15-3: forms take a PSGC barangay; the text still works for old clients."""

from __future__ import annotations

from .conftest import make_user

ANDAGAW = None


def andagaw():
    from places.models import Barangay

    return Barangay.objects.get(name="Andagaw", city__name="Kalibo")


def test_saved_address_with_a_place(api, set_settings) -> None:
    client = api(make_user("customer"))
    place = andagaw()
    body = {"label": "home", "place": place.pk, "street": "Rizal St"}
    response = client.post("/api/me/addresses", body, format="json")
    assert response.status_code == 201, response.json()
    data = response.json()
    assert data["barangay"] == "Andagaw"
    assert data["place"] == place.pk
    assert data["place_label"] == "Andagaw, Kalibo, Aklan"


def test_saved_address_old_client_and_bad_codes(api, set_settings) -> None:
    client = api(make_user("customer"))
    old = client.post(
        "/api/me/addresses",
        {"label": "home", "barangay": "Poblacion", "street": "Rizal St"},
        format="json",
    )
    assert old.status_code == 201 and old.json()["place"] is None
    bad = client.post(
        "/api/me/addresses",
        {"label": "home", "place": "999999999", "street": "Rizal St"},
        format="json",
    )
    assert bad.status_code == 400
    neither = client.post(
        "/api/me/addresses", {"label": "home", "street": "Rizal St"}, format="json"
    )
    assert neither.status_code == 400 and "barangay" in neither.json()


def test_shop_sign_up_takes_a_place(set_settings, food) -> None:
    from shops.serializers import ShopSignUpSerializer

    place = andagaw()
    body = ShopSignUpSerializer(
        data={
            "name": "Kape",
            "category": food.slug,
            "place": place.pk,
            "street": "Rizal",
            "landmark": "Church",
            "lat": 11.7,
            "lng": 122.36,
        }
    )
    assert body.is_valid(), body.errors
    details = body.details()
    assert details.barangay == "Andagaw" and details.place == place


def test_rider_sign_up_keeps_where_they_live(api, set_settings) -> None:
    from catalog.models import Area

    area = Area.objects.filter(active=True).first()
    place = andagaw()
    response = api(make_user("customer")).post(
        "/api/rider/signup",
        {"area": area.pk, "name": "Juan Cruz", "place": place.pk},
        format="json",
    )
    assert response.status_code == 201, response.json()
    assert response.json()["place_label"] == "Andagaw, Kalibo, Aklan"

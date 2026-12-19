"""UI16-6: barangays that didn't match the PSGC list, with a suggestion, and Fix."""

from __future__ import annotations

from .conftest import make_area, make_shop, make_user


def test_unmatched_list_with_a_suggestion_and_fix(api, set_settings, food) -> None:
    from catalog.models import Shop
    from places.models import Province

    admin = make_user("admin")
    area = make_area(
        name="Malay",
        province="Aklan",
        province_place=Province.objects.get(name="Aklan"),
    )
    shop = make_shop(area, food, name="Beach Cafe")
    Shop.objects.filter(pk=shop.pk).update(barangay="Balabagg", place=None)
    client = api(admin)
    rows = client.get("/api/admin/places/unmatched").json()
    row = next(r for r in rows if r["kind"] == "shop" and r["id"] == shop.pk)
    assert row["name"] == "Beach Cafe" and row["barangay"] == "Balabagg"
    assert row["suggestion"]["label"] == "Balabag, Malay, Aklan"
    fixed = client.post(
        "/api/admin/places/fix",
        {"kind": "shop", "id": shop.pk, "place": row["suggestion"]["code"]},
        format="json",
    )
    assert fixed.status_code == 200
    shop.refresh_from_db()
    assert shop.place.name == "Balabag" and shop.barangay == "Balabag"
    assert all(
        r["id"] != shop.pk
        for r in client.get("/api/admin/places/unmatched").json()
        if r["kind"] == "shop"
    )


def test_fix_validation_and_admins_only(api, set_settings) -> None:
    admin = make_user("admin")
    assert (
        api(admin)
        .post(
            "/api/admin/places/fix",
            {"kind": "shop", "id": 0, "place": "060412001"},
            format="json",
        )
        .status_code
        == 404
    )
    assert (
        api(admin)
        .post(
            "/api/admin/places/fix",
            {"kind": "nope", "id": 1, "place": "060412001"},
            format="json",
        )
        .status_code
        == 400
    )
    assert (
        api(make_user("customer")).get("/api/admin/places/unmatched").status_code == 403
    )


def test_shared_names_prefer_the_area_city_or_say_nothing(
    api, set_settings, food
) -> None:
    """Many towns have a Poblacion: the area's own city wins; otherwise no guess."""
    from catalog.models import Shop
    from places.models import City, Province

    admin = make_user("admin")
    aklan = Province.objects.get(name="Aklan")
    with_city = make_area(name="Banga", province="Aklan", province_place=aklan)
    with_city.cities.add(City.objects.get(name="Banga", province=aklan))
    no_city = make_area(
        name="Somewhere in Aklan", province="Aklan", province_place=aklan
    )
    a = make_shop(with_city, food, name="In Banga")
    b = make_shop(no_city, food, name="No city")
    Shop.objects.filter(pk__in=[a.pk, b.pk]).update(barangay="Poblacion", place=None)
    rows = {
        r["id"]: r
        for r in api(admin).get("/api/admin/places/unmatched").json()
        if r["kind"] == "shop"
    }
    assert rows[a.pk]["suggestion"]["label"] == "Poblacion, Banga, Aklan"
    assert rows[b.pk]["suggestion"] is None

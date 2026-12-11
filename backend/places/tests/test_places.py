"""UI15-2: Philippine places (PSGC) for every address picker."""

from __future__ import annotations

import gzip
import json

import pytest


def test_bundled_data_is_complete() -> None:
    from places.loader import read

    data = read()
    assert len(data["regions"]) == 17
    assert len(data["barangays"]) > 40_000
    provinces = {code: name for code, name, _ in data["provinces"]}
    assert provinces["130000000"] == "Metro Manila"
    cities = {c[0]: c for c in data["cities"]}
    # Every city sits in a known province; every barangay in a known city.
    assert all(c[2] in provinces for c in data["cities"])
    assert all(b[2] in cities for b in data["barangays"])


def test_lists_cascade(api, set_settings) -> None:
    client = api()
    provinces = client.get("/api/places/provinces").json()
    aklan = next(p for p in provinces if p["name"] == "Aklan")
    cities = client.get("/api/places/cities", {"province": aklan["code"]}).json()
    kalibo = next(c for c in cities if c["name"] == "Kalibo")
    assert kalibo["kind"] == "municipality"
    barangays = client.get("/api/places/barangays", {"city": kalibo["code"]}).json()
    assert any(b["name"] == "Andagaw" for b in barangays)
    assert client.get("/api/places/cities", {"province": "x"}).status_code == 400


def test_search_and_detail(api, set_settings) -> None:
    client = api()
    hits = client.get("/api/places/search", {"q": "andagaw kalibo"}).json()
    assert hits and hits[0]["label"] == "Andagaw, Kalibo, Aklan"
    detail = client.get(f"/api/places/barangays/{hits[0]['code']}").json()
    assert detail["city"] == "Kalibo" and detail["province"] == "Aklan"
    assert client.get("/api/places/search", {"q": "a"}).status_code == 400


def test_import_is_idempotent_and_reports_changes(set_settings, tmp_path) -> None:
    from places.loader import load, read
    from places.models import Barangay

    assert all(v["added"] == 0 for v in load().values())  # already loaded
    data = read()
    renamed = data["barangays"][0]
    renamed[1] = renamed[1] + " (renamed)"
    dropped = data["barangays"].pop(1)
    path = tmp_path / "psgc.json.gz"
    path.write_bytes(gzip.compress(json.dumps(data).encode()))
    report = load(path=path)
    assert report["barangays"] == {"added": 0, "changed": 1, "inactive": 1}
    assert Barangay.objects.get(pk=renamed[0]).name.endswith("(renamed)")
    assert Barangay.objects.get(pk=dropped[0]).active is False


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Brgy. Andagao", "andagao"),
        ("Poblacion", "poblacion"),
        ("Pob.", "poblacion"),
        ("Adams (Pob.)", "adams poblacion"),
        ("Sta. Cruz", "santa cruz"),
    ],
)
def test_names_compare_loosely(text, expected) -> None:
    from places.matching import norm

    assert norm(text) == expected


def test_old_rows_get_their_place(set_settings, food) -> None:
    from catalog.models import Shop
    from places.matching import match_areas, match_rows

    from .conftest import make_area, make_shop

    area = make_area(name="Malay", province="Aklan")
    shop, unknown = make_shop(area, food), make_shop(area, food)
    Shop.objects.filter(pk=shop.pk).update(barangay="Brgy. Balabag", place=None)
    Shop.objects.filter(pk=unknown.pk).update(barangay="Nowhere at all", place=None)
    match_areas()
    assert list(area.cities.values_list("name", flat=True)) == ["Malay"]
    problems = match_rows()
    shop.refresh_from_db()
    unknown.refresh_from_db()
    assert shop.place.name == "Balabag" and shop.place.city.name == "Malay"
    assert unknown.place is None
    assert any(f"Shop #{unknown.pk}" in p for p in problems)
    assert Shop.objects.filter(pk=shop.pk, place__city__province__name="Aklan").exists()

"""Customer picks an area and sees open shops (S1-09.1).

Rules:
- GET /api/areas lists the pilot areas, public.
- GET /api/shops?area= lists the approved shops of that area, public:
  open shops first, then closed ones (still listed, but not orderable).
- Each shop carries a delivery fee estimate to the area center, worked out
  from the delivery_base_fee and delivery_per_km settings.
- A paused area returns its notice so the home page can show it.
- Nothing private (owner number, ID photo) is ever returned.
"""

from __future__ import annotations

from datetime import datetime, time
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_shop, make_user

MANILA = ZoneInfo("Asia/Manila")


def shops_url(area) -> str:
    return f"/api/shops?area={area.pk}"


def names(response) -> list[str]:
    return [shop["name"] for shop in response.json()["shops"]]


def test_pilot_areas_are_seeded(api, set_settings) -> None:
    response = api().get("/api/areas")

    assert response.status_code == 200
    listed = {area["name"] for area in response.json()}
    assert {
        "San Jose de Buenavista",
        "Kalibo",
        "Roxas City",
        "Cavinte",
        "Pakil",
    } <= listed


def test_areas_hide_inactive(api, area) -> None:
    from catalog.models import Area

    Area.objects.filter(pk=area.pk).update(active=False)

    response = api().get("/api/areas")
    assert area.name not in {a["name"] for a in response.json()}


def test_open_shops_first(api, area, food) -> None:
    make_shop(area, food, name="B closed", hours=None)
    make_shop(area, food, name="A open")
    make_shop(area, food, name="C open")

    response = api().get(shops_url(area))

    assert response.status_code == 200, response.content
    assert names(response) == ["A open", "C open", "B closed"]


def test_closed_shops_marked(api, area, food) -> None:
    make_shop(area, food, name="Closed", hours=None)

    shop = api().get(shops_url(area)).json()["shops"][0]

    assert shop["is_open"] is False
    assert shop["can_order"] is False


def test_open_shop_can_take_orders(api, area, food) -> None:
    make_shop(area, food, name="Open")

    shop = api().get(shops_url(area)).json()["shops"][0]

    assert shop["is_open"] is True
    assert shop["can_order"] is True


def test_only_shops_delivering_to_area(api, area, food, set_settings) -> None:
    from django.contrib.gis.geos import Point

    from catalog.models import Area

    other = Area.objects.create(
        name="Elsewhere", province="Aklan", center=Point(122.36, 11.70, srid=4326)
    )
    make_shop(area, food, name="Mine")
    make_shop(other, food, name="Theirs")
    make_shop(area, food, name="Pending", status="pending")

    assert names(api().get(shops_url(area))) == ["Mine"]


def test_delivery_fee_estimate_from_settings(api, area, food, set_settings) -> None:
    make_shop(area, food)

    fee = Decimal(
        api().get(shops_url(area)).json()["shops"][0]["delivery_fee_estimate"]
    )
    # About 1 km from the center: 39 + 10 x ~1.
    assert Decimal("48") <= fee <= Decimal("50")

    set_settings(delivery_base_fee=20)
    fee = Decimal(
        api().get(shops_url(area)).json()["shops"][0]["delivery_fee_estimate"]
    )
    assert Decimal("29") <= fee <= Decimal("31")


def test_paused_area_shows_notice(api, area, food) -> None:
    from catalog.models import Area

    make_shop(area, food, name="Open")
    Area.objects.filter(pk=area.pk).update(paused=True, pause_reason="Typhoon signal 2")

    body = api().get(shops_url(area)).json()

    assert body["area"]["paused"] is True
    assert body["area"]["pause_reason"] == "Typhoon signal 2"
    assert all(shop["can_order"] is False for shop in body["shops"])


def test_unknown_area_is_404(api, set_settings) -> None:
    assert api().get("/api/shops?area=999999999").status_code == 404


def test_area_is_required(api, set_settings) -> None:
    assert api().get("/api/shops").status_code == 400


def test_no_private_data(api, area, food) -> None:
    shop = make_shop(area, food)

    body = api().get(shops_url(area)).content.decode()

    assert shop.owner.account.mobile not in body
    assert "id_photo" not in body
    assert "owner" not in body


def test_is_open_follows_store_hours() -> None:
    """Pure rule: a shop is open between its hours, overnight hours wrap."""
    from catalog.hours import open_between

    morning = datetime(2026, 11, 30, 9, 0, tzinfo=MANILA)
    late = datetime(2026, 11, 30, 23, 30, tzinfo=MANILA)

    assert open_between(time(8, 0), time(17, 0), morning.time())
    assert not open_between(time(8, 0), time(17, 0), late.time())
    assert open_between(time(18, 0), time(2, 0), late.time())
    assert not open_between(time(18, 0), time(2, 0), morning.time())


def test_is_open_uses_manila_day(area, food) -> None:
    from catalog.hours import is_open
    from catalog.models import StoreHours

    shop = make_shop(area, food, hours=(time(8, 0), time(17, 0)))
    monday = datetime(2026, 11, 30, 10, 0, tzinfo=MANILA)
    StoreHours.objects.filter(shop=shop, day=monday.weekday()).update(closed=True)

    assert not is_open(shop, monday)
    tuesday = datetime(2026, 12, 1, 10, 0, tzinfo=MANILA)
    assert is_open(shop, tuesday)
    assert not is_open(shop, tuesday.replace(hour=18))


def test_shop_without_hours_is_closed(area, food) -> None:
    from catalog.hours import is_open
    from catalog.models import StoreHours

    shop = make_shop(area, food)
    StoreHours.objects.filter(shop=shop).delete()

    assert not is_open(shop, datetime(2026, 11, 30, 10, 0, tzinfo=MANILA))


def test_signed_in_users_see_the_same_list(api, area, food) -> None:
    make_shop(area, food, name="Open")

    response = api(make_user("customer")).get(shops_url(area))
    assert names(response) == ["Open"]


def test_catalog_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/areas"]["GET"] is not None
    assert schema["/api/shops"]["GET"] is not None


@pytest.mark.parametrize(
    "slug", ["food", "groceries", "retail", "local-goods", "services"]
)
def test_categories_are_seeded(set_settings, slug) -> None:
    from catalog.models import Category

    assert Category.objects.filter(slug=slug).exists()


def test_categories_endpoint(api, set_settings) -> None:
    response = api().get("/api/categories")

    assert response.status_code == 200
    services = next(c for c in response.json() if c["slug"] == "services")
    assert services["kind"] == "service"


def test_areas_give_their_center(api, area) -> None:
    listed = next(a for a in api().get("/api/areas").json() if a["id"] == area.pk)

    assert listed["lat"] == pytest.approx(area.center.y)
    assert listed["lng"] == pytest.approx(area.center.x)

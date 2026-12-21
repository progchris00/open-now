"""UI15-2: match free-text places (old rows) to PSGC codes.

Only fills a row when exactly one barangay fits; anything ambiguous or
unknown is reported for an admin to fix, never guessed.
"""

from __future__ import annotations

import re
from collections import defaultdict

ABBREVIATIONS = [
    (r"\bpob\b\.?", "poblacion"),
    (r"\bsto\b\.?", "santo"),
    (r"\bsta\b\.?", "santa"),
    (r"\bsan\.", "san"),
]


def norm(text: str) -> str:
    """'Brgy. Andagao (Pob.)' → 'andagao poblacion'."""
    t = (text or "").lower().strip()
    t = re.sub(r"^(barangay|brgy\.?|bgy\.?)\s+", "", t)
    for pattern, word in ABBREVIATIONS:
        t = re.sub(pattern, word, t)
    t = re.sub(r"[().,'’\-]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def city_norm(text: str) -> str:
    return norm(
        re.sub(r"^city of\s+", "", (text or "").strip(), flags=re.I)
    ).removesuffix(" city")


def _get(apps, app, model):
    if apps is not None:
        return apps.get_model(app, model)
    from django.apps import apps as live

    return live.get_model(app, model)


def match_areas(apps=None) -> list[str]:
    """Each area: its PSGC province (by name) and, when the area is named like
    a city or municipality of that province, that city."""
    Area = _get(apps, "catalog", "Area")
    Province = _get(apps, "places", "Province")
    City = _get(apps, "places", "City")
    provinces = defaultdict(list)
    for p in Province.objects.all():
        provinces[norm(p.name)].append(p)
    provinces["ncr"] = provinces["metro manila"]
    problems = []
    for area in Area.objects.all():
        if area.province_place_id is None:
            found = provinces.get(norm(area.province), [])
            if len(found) == 1:
                area.province_place = found[0]
                area.save(update_fields=["province_place"])
            else:
                problems.append(
                    f"Area {area.name}: province “{area.province}” not found"
                )
                continue
        if not area.cities.exists():
            wanted = city_norm(area.name)
            cities = [
                c
                for c in City.objects.filter(province_id=area.province_place_id)
                if city_norm(c.name) == wanted
            ]
            if len(cities) == 1:
                area.cities.add(cities[0])
    return problems


def _barangay_index(apps):
    Barangay = _get(apps, "places", "Barangay")
    by_province = defaultdict(lambda: defaultdict(list))
    for code, name, city_id, province_id in Barangay.objects.values_list(
        "code", "name", "city_id", "city__province_id"
    ):
        by_province[province_id][norm(name)].append((code, city_id))
    return by_province


def _pick(index, area, text, area_cities):
    if area is None or area.province_place_id is None or not text:
        return None
    found = index[area.province_place_id].get(norm(text), [])
    if len(found) > 1 and area_cities:
        found = [f for f in found if f[1] in area_cities]
    return found[0][0] if len(found) == 1 else None


def match_rows(apps=None) -> list[str]:
    """Shops, riders, orders and saved addresses with no place yet."""
    Area = _get(apps, "catalog", "Area")
    index = _barangay_index(apps)
    areas = {a.pk: a for a in Area.objects.all()}
    cities = {
        a.pk: set(a.cities.values_list("code", flat=True)) for a in areas.values()
    }
    problems = []

    def run(model, label, area_of, text_of):
        changed = []
        for row in model.objects.filter(place__isnull=True):
            text = text_of(row)
            if not text:
                continue
            area_id = area_of(row)
            code = _pick(index, areas.get(area_id), text, cities.get(area_id, set()))
            if code:
                row.place_id = code
                changed.append(row)
            else:
                problems.append(f"{label} #{row.pk}: “{text}” not matched")
        model.objects.bulk_update(changed, ["place"], batch_size=1000)

    Shop = _get(apps, "catalog", "Shop")
    run(Shop, "Shop", lambda r: r.area_id, lambda r: r.barangay)
    Order = _get(apps, "orders", "Order")
    shop_area = dict(Shop.objects.values_list("pk", "area_id"))
    run(Order, "Order", lambda r: shop_area.get(r.shop_id), lambda r: r.barangay)
    # A saved address has no area: try the areas until exactly one fits.
    Address = _get(apps, "accounts", "Address")
    changed = []
    for row in Address.objects.filter(place__isnull=True):
        codes = {
            c
            for a in areas.values()
            if (c := _pick(index, a, row.barangay, cities.get(a.pk, set())))
        }
        if len(codes) == 1:
            row.place_id = codes.pop()
            changed.append(row)
        elif row.barangay:
            problems.append(f"Address #{row.pk}: “{row.barangay}” not matched")
    Address.objects.bulk_update(changed, ["place"], batch_size=1000)
    return problems

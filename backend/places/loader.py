"""Load (or refresh) the PSGC places from the bundled data file."""

from __future__ import annotations

import gzip
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data" / "psgc.json.gz"


def read(path: Path = DATA) -> dict:
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        return json.load(handle)


def load(apps=None, path: Path = DATA) -> dict[str, dict[str, int]]:
    """Idempotent: adds new places, renames changed ones, and marks places
    that are no longer listed as inactive (never deletes). Returns counts."""
    get = (lambda name: apps.get_model("places", name)) if apps else _models
    Region, Province, City, Barangay = (
        get(n) for n in ("Region", "Province", "City", "Barangay")
    )
    data = read(path)
    report: dict[str, dict[str, int]] = {}

    def sync(model, rows, fields, build, label):
        existing = {o.pk: o for o in model.objects.all()}
        new, changed = [], []
        for row in rows:
            obj = existing.pop(row[0], None)
            values = build(row)
            if obj is None:
                new.append(model(code=row[0], **values))
                continue
            if any(getattr(obj, f) != v for f, v in values.items()):
                for f, v in values.items():
                    setattr(obj, f, v)
                changed.append(obj)
        model.objects.bulk_create(new, batch_size=2000)
        if changed:
            model.objects.bulk_update(changed, list(fields), batch_size=2000)
        gone = [pk for pk, o in existing.items() if getattr(o, "active", False)]
        if gone and hasattr(model, "active"):
            model.objects.filter(pk__in=gone).update(active=False)
        report[label] = {
            "added": len(new),
            "changed": len(changed),
            "inactive": len(gone),
        }

    sync(Region, data["regions"], ["name"], lambda r: {"name": r[1]}, "regions")
    sync(
        Province,
        data["provinces"],
        ["name", "region_id", "active"],
        lambda r: {"name": r[1], "region_id": r[2], "active": True},
        "provinces",
    )
    sync(
        City,
        data["cities"],
        ["name", "province_id", "kind", "active"],
        lambda r: {"name": r[1], "province_id": r[2], "kind": r[3], "active": True},
        "cities",
    )
    sync(
        Barangay,
        data["barangays"],
        ["name", "city_id", "active"],
        lambda r: {"name": r[1], "city_id": r[2], "active": True},
        "barangays",
    )
    return report


def _models(name):
    from . import models

    return getattr(models, name)

"""UI15-3: a PSGC barangay code in a request (customer, merchant, rider forms)."""

from __future__ import annotations

from rest_framework import serializers

from .models import Barangay


class PlaceField(serializers.CharField):
    """Takes a 9-digit PSGC barangay code; gives back the Barangay. Optional:
    old clients still send only the barangay text."""

    def __init__(self, **kwargs):
        kwargs.setdefault("required", False)
        kwargs.setdefault("allow_null", True)
        kwargs.setdefault(
            "help_text", "The PSGC code of the barangay (from /api/places)."
        )
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        code = super().to_internal_value(data).strip()
        if not (code.isdigit() and len(code) == 9):
            raise serializers.ValidationError("Choose a barangay from the list.")
        place = (
            Barangay.objects.filter(pk=code, active=True)
            .select_related("city__province")
            .first()
        )
        if place is None:
            raise serializers.ValidationError("Choose a barangay from the list.")
        return place

    def to_representation(self, value):
        return getattr(value, "pk", value)


def label_of(place) -> str:
    """'Andagaw, Kalibo, Aklan' (empty when there is no place)."""
    if place is None:
        return ""
    return f"{place.name}, {place.city.name}, {place.city.province.name}"


def with_place(attrs: dict, *, required: bool = True) -> dict:
    """A chosen place fills the barangay text; without one, the text is needed."""
    place = attrs.get("place")
    if place is not None:
        attrs["barangay"] = place.name
    elif required and not (attrs.get("barangay") or "").strip():
        raise serializers.ValidationError({"barangay": "Choose your barangay."})
    return attrs

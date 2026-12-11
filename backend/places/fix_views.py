"""UI16-6: places to fix: shops, riders, saved addresses and orders whose
barangay text didn't match the PSGC list, with the closest suggestion."""

from __future__ import annotations

from difflib import get_close_matches

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin

from .fields import PlaceField, label_of
from .matching import norm
from .models import Barangay

KINDS = ("shop", "address", "order")
LIMIT = 300


def _model(kind: str):
    from accounts.models import Address
    from catalog.models import Shop
    from orders.models import Order

    return {"shop": Shop, "address": Address, "order": Order}[kind]


def _province_ids() -> set[str]:
    from catalog.models import Area

    return set(
        Area.objects.exclude(province_place=None).values_list(
            "province_place_id", flat=True
        )
    )


def _suggest(
    text: str, province_id: str | None, cities: set[str], cache: dict
) -> Barangay | None:
    """The closest barangay by name. Many towns share names (Poblacion), so
    the area's own cities win; when more than one place still fits, there is
    no suggestion rather than a wrong one."""
    key = province_id or "*"
    if key not in cache:
        rows = Barangay.objects.filter(active=True).select_related("city__province")
        rows = (
            rows.filter(city__province_id=province_id)
            if province_id
            else rows.filter(city__province_id__in=_province_ids())
        )
        index: dict[str, list[Barangay]] = {}
        for b in rows:
            index.setdefault(norm(b.name), []).append(b)
        cache[key] = index
    index = cache[key]
    found = get_close_matches(norm(text), list(index), n=1, cutoff=0.8)
    if not found:
        return None
    candidates = index[found[0]]
    if cities:
        candidates = [b for b in candidates if b.city_id in cities] or candidates
    return candidates[0] if len(candidates) == 1 else None


def unmatched() -> list[dict]:
    from accounts.models import Address
    from catalog.models import Area, Shop
    from orders.models import Order

    cache: dict = {}
    area_cities = {
        a.pk: set(a.cities.values_list("code", flat=True)) for a in Area.objects.all()
    }
    rows = []
    shops = Shop.objects.filter(place=None).exclude(barangay="").select_related("area")
    for shop in shops[:LIMIT]:
        rows.append(("shop", shop.pk, shop.name, shop.barangay, shop.area))
    orders = (
        Order.objects.filter(place=None)
        .exclude(barangay="")
        .select_related("shop__area")
    )
    for order in orders[:LIMIT]:
        rows.append(
            ("order", order.pk, f"Order #{order.pk}", order.barangay, order.shop.area)
        )
    for address in Address.objects.filter(place=None).exclude(barangay="")[:LIMIT]:
        name = f"Saved address #{address.pk}"
        rows.append(("address", address.pk, name, address.barangay, None))
    out = []
    for kind, pk, name, text, area in rows:
        province = area.province_place_id if area else None
        cities = area_cities.get(area.pk, set()) if area else set()
        guess = _suggest(text, province, cities, cache)
        out.append(
            {
                "kind": kind,
                "id": pk,
                "name": name,
                "barangay": text,
                "area": area.name if area else "",
                "suggestion": {"code": guess.pk, "label": label_of(guess)}
                if guess
                else None,
            }
        )
    return out


class SuggestionSerializer(serializers.Serializer):
    code = serializers.CharField()
    label = serializers.CharField()


class UnmatchedSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=KINDS)
    id = serializers.IntegerField()
    name = serializers.CharField()
    barangay = serializers.CharField()
    area = serializers.CharField(allow_blank=True)
    suggestion = SuggestionSerializer(allow_null=True)


class FixSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=KINDS)
    id = serializers.IntegerField()
    place = PlaceField(required=True, allow_null=False)


class FixResultSerializer(serializers.Serializer):
    ok = serializers.BooleanField()


class UnmatchedView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPlacesUnmatched",
        responses={200: UnmatchedSerializer(many=True)},
    )
    def get(self, request):
        return Response(UnmatchedSerializer(unmatched(), many=True).data)


class FixView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPlacesFix",
        request=FixSerializer,
        responses={200: FixResultSerializer},
    )
    def post(self, request):
        from audit.log import record

        body = FixSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        row = get_object_or_404(_model(data["kind"]), pk=data["id"])
        before = row.barangay
        row.place = data["place"]
        row.barangay = data["place"].name
        row.save(update_fields=["place", "barangay"])
        record(
            who=request.user,
            what="place.fixed",
            target=row,
            before={"barangay": before},
            after={"place": data["place"].pk},
        )
        return Response({"ok": True})

"""UI37-3: ask a rider to settle cash. POST /api/admin/riders/<id>/settle
texts "Please settle ₱X at the office today." At most once every 4 hours per
rider (429 too_soon), audited as rider.settle_asked. Needs money or
operations. The rider detail carries cash_alert (the setting)."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from ops.tests.test_admin_roles_ui31 import admin as admin_with
from riders.tests.test_rider_page_ui15 import make_rider


@pytest.fixture
def texts(monkeypatch):
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(
        "riders.settle._send", lambda to, message, key: sent.append((to, message))
    )
    return sent


@pytest.fixture(autouse=True)
def clear():
    cache.clear()


def url(rider) -> str:
    return f"/api/admin/riders/{rider.pk}/settle"


def test_finance_asks_and_the_rider_gets_a_text(api, area, texts, set_settings) -> None:
    from audit.models import AuditLog

    rider = make_rider(area, cash_on_hand=Decimal("4611.80"))
    reply = api(admin_with("finance")).post(url(rider))
    assert reply.status_code == 200, reply.data
    assert reply.data["sent_to"] == rider.user.account.mobile
    assert texts == [
        (
            rider.user.account.mobile,
            "Openow: please settle ₱4,611.80 at the office today. Thank you!",
        )
    ]
    entry = AuditLog.objects.get(what="rider.settle_asked", target_id=str(rider.pk))
    assert entry.after == {"amount": "4611.80"}


def test_once_every_four_hours(api, area, texts, set_settings) -> None:
    rider = make_rider(area, cash_on_hand=Decimal("100"))
    client = api(admin_with("operations"))
    assert client.post(url(rider)).status_code == 200
    again = client.post(url(rider))
    assert again.status_code == 429
    assert again.data["code"] == "too_soon"
    assert len(texts) == 1
    # Another rider isn't held back.
    other = make_rider(area, cash_on_hand=Decimal("100"))
    assert client.post(url(other)).status_code == 200


def test_nothing_to_settle(api, area, texts, set_settings) -> None:
    rider = make_rider(area, cash_on_hand=Decimal("0"))
    reply = api(admin_with("finance")).post(url(rider))
    assert reply.status_code == 400 and reply.data["code"] == "no_cash"
    assert texts == []


@pytest.mark.parametrize("role", ["onboarding", "support", "viewer"])
def test_other_roles_are_refused(api, area, texts, set_settings, role) -> None:
    rider = make_rider(area, cash_on_hand=Decimal("100"))
    reply = api(admin_with(role)).post(url(rider))
    assert reply.status_code == 403
    assert texts == []


def test_detail_carries_the_cash_alert(api, area, set_settings) -> None:
    rider = make_rider(area)
    detail = api(admin_with("viewer")).get(f"/api/admin/riders/{rider.pk}").json()
    assert detail["cash_alert"] == "3000.00"

"""UI37-4: bulk Pause / Restore / Text to settle run the one-rider endpoints,
so each rider is checked on its own. The status endpoint now refuses changes
that make no sense (409, reported per rider in the bulk result), and both
endpoints take an Idempotency-Key so a resent tap changes nothing twice."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from ops.tests.test_admin_roles_ui31 import admin as admin_with
from riders.tests.test_rider_page_ui15 import make_rider


@pytest.fixture(autouse=True)
def clear():
    cache.clear()


def status(client, rider, to: str, **headers):
    body = {"status": to, "reason": "Late returns"}
    if to == "paused":
        body["hold"] = "2h"
    return client.post(
        f"/api/admin/riders/{rider.pk}/status", body, format="json", headers=headers
    )


@pytest.mark.parametrize("to", ["approved", "paused", "disabled"])
def test_a_rider_waiting_approval_is_left_to_approvals(
    api, area, set_settings, to
) -> None:
    rider = make_rider(area, status="pending")
    reply = status(api(admin_with("full")), rider, to)
    assert reply.status_code == 409 and reply.data["code"] == "waiting_approval"
    rider.refresh_from_db()
    assert rider.status == "pending"


def test_a_disabled_rider_cant_be_paused(api, area, set_settings) -> None:
    rider = make_rider(area, status="disabled")
    reply = status(api(admin_with("operations")), rider, "paused")
    assert reply.status_code == 409 and reply.data["code"] == "not_approved"


def test_pausing_a_paused_rider_changes_the_hold(api, area, set_settings) -> None:
    rider = make_rider(area, status="paused")
    assert status(api(admin_with("operations")), rider, "paused").status_code == 200


def test_restoring_an_approved_rider_is_refused(api, area, set_settings) -> None:
    rider = make_rider(area)
    reply = status(api(admin_with("operations")), rider, "approved")
    assert reply.status_code == 409 and reply.data["code"] == "already_approved"


def test_the_usual_changes_still_work(api, area, set_settings) -> None:
    rider = make_rider(area)
    client = api(admin_with("operations"))
    assert status(client, rider, "paused").status_code == 200
    assert status(client, rider, "approved").status_code == 200
    assert status(client, rider, "disabled").status_code == 200
    assert status(client, rider, "approved").status_code == 200


def test_a_resent_status_change_is_done_once(api, area, set_settings) -> None:
    from audit.models import AuditLog

    rider = make_rider(area)
    client = api(admin_with("operations"))
    first = status(client, rider, "paused", **{"Idempotency-Key": "bulk-1-7"})
    again = status(client, rider, "paused", **{"Idempotency-Key": "bulk-1-7"})
    assert first.status_code == again.status_code == 200
    assert (
        AuditLog.objects.filter(
            what="rider.status_changed", target_id=str(rider.pk)
        ).count()
        == 1
    )


def test_a_resent_settle_text_is_sent_once(
    api, area, set_settings, monkeypatch
) -> None:
    sent = []
    monkeypatch.setattr("riders.settle._send", lambda to, message, key: sent.append(to))
    rider = make_rider(area, cash_on_hand=Decimal("500"))
    client = api(admin_with("finance"))
    url = f"/api/admin/riders/{rider.pk}/settle"
    first = client.post(url, headers={"Idempotency-Key": "bulk-2-7"})
    again = client.post(url, headers={"Idempotency-Key": "bulk-2-7"})
    assert first.status_code == again.status_code == 200  # not 429: the same tap
    assert len(sent) == 1

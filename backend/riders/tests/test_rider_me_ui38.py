"""UI38-3: the rider's own record carries the cash alert (read-only), so Home
can say "Settle soon"."""

from __future__ import annotations

from riders.tests.test_rider_page_ui15 import make_rider


def test_rider_sees_the_cash_alert(api, area, set_settings) -> None:
    rider = make_rider(area)
    reply = api(rider.user).get("/api/rider/me")
    assert reply.status_code == 200
    assert reply.data["cash_alert"] == "3000.00"
    set_settings(rider_cash_alert=0)
    assert api(rider.user).get("/api/rider/me").data["cash_alert"] == "0.00"

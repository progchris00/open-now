"""Failed delivery (S4-02.1), the return (S4-04.1) and admin cash cases
(S4-08.1).

Rules (plan 6.3, 7, 8.1):
- A rider with the order can fail it: customer unreachable (only after
  failed_calls calls and failed_wait_minutes of waiting), refused, or short
  on cash. With rider -> Failed delivery, with the reason, calls and wait;
  nothing is marked paid.
- The rider brings the items back; the shop confirms the return and
  refunds the rider what they paid at pickup plus the return_fee: two
  never-edited cash records, shop -> rider. The rider's cash goes back up.
- An admin decides a cash problem with a note, optionally with a
  correcting cash record; the order's cash problem is then closed.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from .conftest import make_user
from .test_delivery import cash_lines, rider_post, shop_post


@pytest.fixture
def with_rider(flow, set_settings):
    set_settings(failed_calls=2, failed_wait_minutes=10, return_fee=30)
    rider_post(flow, "pickup")
    shop_post(flow, "received")
    return flow


def fail(flow, **body):
    return rider_post(flow, "fail", body)


def test_unreachable_needs_the_calls_and_the_wait(with_rider) -> None:
    too_soon = fail(with_rider, reason="unreachable", calls=1, waited_minutes=10)
    assert too_soon.status_code == 400

    ok = fail(with_rider, reason="unreachable", calls=2, waited_minutes=10)
    assert ok.status_code == 200, ok.content
    order = with_rider["order"]
    order.refresh_from_db()
    assert order.status == "failed"
    assert "unreachable" in order.status_history.last().reason


def test_refused_and_short_fail_at_once(with_rider) -> None:
    response = fail(with_rider, reason="refused", calls=0, waited_minutes=0)

    assert response.status_code == 200
    assert [line[0] for line in cash_lines(with_rider["order"])] == ["shop_payout"]


def test_cannot_fail_after_collecting(with_rider) -> None:
    rider_post(with_rider, "collect", {"amount_received": "1000.00"})

    response = fail(with_rider, reason="refused", calls=0, waited_minutes=0)
    assert response.status_code == 409


def test_return_refunds_the_rider_with_the_fee(with_rider) -> None:
    from audit.models import AuditLog

    fail(with_rider, reason="refused", calls=0, waited_minutes=0)
    rider = with_rider["rider"]
    rider.refresh_from_db()
    assert rider.cash_on_hand == Decimal("460.00")

    response = shop_post(with_rider, "return-received")

    assert response.status_code == 200, response.content
    assert cash_lines(with_rider["order"])[1:] == [
        ("refund", "shop", "rider", Decimal("540.00")),
        ("return_fee", "shop", "rider", Decimal("30.00")),
    ]
    rider.refresh_from_db()
    assert rider.cash_on_hand == Decimal("1030.00")
    assert AuditLog.objects.filter(
        what="order.returned", target_id=str(with_rider["order"].pk)
    ).exists()

    again = shop_post(with_rider, "return-received")
    assert again.status_code == 200
    assert len(cash_lines(with_rider["order"])) == 3


def test_return_only_for_failed_orders(with_rider) -> None:
    assert shop_post(with_rider, "return-received").status_code == 409


def test_rider_task_shows_the_return(with_rider) -> None:
    fail(with_rider, reason="refused", calls=0, waited_minutes=0)

    task = with_rider["api"](with_rider["rider"].user).get("/api/rider/task").json()
    assert task["order"]["status"] == "failed"

    shop_post(with_rider, "return-received")
    task = with_rider["api"](with_rider["rider"].user).get("/api/rider/task").json()
    assert task["order"] is None


def test_admin_decides_a_cash_problem_with_a_correction(flow) -> None:
    from audit.models import AuditLog

    rider_post(flow, "pickup")
    shop_post(flow, "cash-issue", {"reason": "Rider paid 500 only"})
    admin = make_user("admin")

    cases = flow["api"](admin).get("/api/admin/cash-cases").json()
    assert flow["order"].pk in [case["id"] for case in cases]

    response = flow["api"](admin).post(
        f"/api/admin/cash-cases/{flow['order'].pk}",
        {
            "note": "Rider paid 40 more on the spot",
            "correction": {
                "amount": "40.00",
                "from_party": "rider",
                "to_party": "shop",
            },
        },
        format="json",
    )

    assert response.status_code == 200, response.content
    order = flow["order"]
    order.refresh_from_db()
    assert order.cash_issue == ""
    assert cash_lines(order)[-1] == ("correction", "rider", "shop", Decimal("40.00"))
    assert AuditLog.objects.filter(
        what="order.cash_case_decided", target_id=str(order.pk)
    ).exists()


def test_cash_case_needs_a_note(flow) -> None:
    rider_post(flow, "pickup")
    shop_post(flow, "cash-issue", {"reason": "x"})

    response = flow["api"](make_user("admin")).post(
        f"/api/admin/cash-cases/{flow['order'].pk}", {"note": ""}, format="json"
    )
    assert response.status_code == 400

# ruff: noqa: F811  (fixtures are imported from the sign-up tests)
"""UI87-5: a rider submits their sign-up for review.

- POST /api/rider/submit: 409 not_ready until the details, both photos and the
  orientation are done; then sets submitted_at once (a second call keeps it).
- RiderMe and the admin rider rows carry submitted_at.
- A document change after approval (UI78) clears it: the rider submits again.
"""

from __future__ import annotations

from .conftest import make_user
from .test_rider_signup import (  # noqa: F401
    approve,
    customer,
    ready_rider,
    rider,
    sent_sms,
    upload,
)

SUBMIT = "/api/rider/submit"


def test_submit_needs_everything_done(api, rider) -> None:
    response = api(rider).post(SUBMIT)
    assert response.status_code == 409
    assert response.json()["code"] == "not_ready"


def test_submit_sets_the_time_once(api, ready_rider) -> None:
    first = api(ready_rider).post(SUBMIT)
    assert first.status_code == 200, first.content
    when = first.json()["submitted_at"]
    assert when
    second = api(ready_rider).post(SUBMIT)
    assert second.json()["submitted_at"] == when
    assert api(ready_rider).get("/api/rider/me").json()["submitted_at"] == when


def test_admin_rows_show_it(api, ready_rider) -> None:
    api(ready_rider).post(SUBMIT)
    rows = api(make_user("admin")).get("/api/admin/riders").json()
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert any(r["submitted_at"] for r in rows)


def test_a_document_change_after_approval_clears_it(api, ready_rider, sent_sms) -> None:
    api(ready_rider).post(SUBMIT)
    assert approve(api, ready_rider).status_code == 200
    response = api(ready_rider).post(
        "/api/rider/photos/selfie", {"photo": upload()}, format="multipart"
    )
    assert response.status_code in (200, 201), response.content
    assert api(ready_rider).get("/api/rider/me").json()["submitted_at"] is None

# ruff: noqa: F811  (fixtures are imported from the sign-up and dispatch tests)
"""UI78: riders view, replace and delete their own documents.

- GET /api/rider/photos/{kind}: the rider's own photo (private, no-store,
  audited); 404 when there is none or the kind is unknown.
- POST replaces, DELETE removes. For an approved or paused rider either one
  sends the account back to review: pending, offline, docs_changed_at set,
  any open offer passed on. A pending rider just uploads or deletes.
- Refused (409 busy) while the rider carries an order.
- Approval clears docs_changed_at and still needs both photos.
- Accepting an offer needs an approved rider.
"""

from __future__ import annotations

import pytest

from .test_dispatch import make_rider, offer, offer_settings, ready_order, shop  # noqa: F401
from .test_rider_signup import (  # noqa: F401
    approve,
    customer,
    ready_rider,
    rider,
    sent_sms,
    upload,
)


def photo_url(kind: str) -> str:
    return f"/api/rider/photos/{kind}"


@pytest.fixture
def approved(api, ready_rider, sent_sms):
    assert approve(api, ready_rider).status_code == 200
    return ready_rider


def profile(user):
    from riders.models import Rider

    return Rider.objects.get(user=user)


def test_rider_views_own_photo_and_it_is_audited(api, approved) -> None:
    from audit.models import AuditLog

    response = api(approved).get(photo_url("license"))
    assert response.status_code == 200
    assert response["Cache-Control"] == "private, no-store"
    assert AuditLog.objects.filter(what="rider.license_viewed").exists()
    assert api(approved).get(photo_url("passport")).status_code == 404


@pytest.mark.parametrize("change", ["replace", "delete"])
def test_changing_a_document_sends_an_approved_rider_back_to_review(
    api, approved, change
) -> None:
    rider = profile(approved)
    rider.online = True
    rider.save(update_fields=["online"])
    if change == "replace":
        response = api(approved).post(
            photo_url("license"), {"photo": upload()}, format="multipart"
        )
    else:
        response = api(approved).delete(photo_url("license"))
    assert response.status_code == 200, response.content
    body = response.json()
    assert body["status"] == "pending"
    assert body["docs_changed_at"]
    rider.refresh_from_db()
    assert rider.status == "pending" and rider.online is False
    assert bool(rider.license_photo) is (change == "replace")
    if change == "delete":
        assert api(approved).get(photo_url("license")).status_code == 404


def test_approval_needs_both_photos_and_clears_the_flag(api, approved) -> None:
    api(approved).delete(photo_url("selfie"))
    assert approve(api, approved).status_code == 409
    api(approved).post(photo_url("selfie"), {"photo": upload()}, format="multipart")
    assert approve(api, approved).status_code == 200
    rider = profile(approved)
    assert rider.status == "approved" and rider.docs_changed_at is None


def test_pending_rider_just_uploads_and_deletes(api, ready_rider) -> None:
    assert api(ready_rider).delete(photo_url("selfie")).status_code == 200
    rider = profile(ready_rider)
    assert rider.status == "pending" and rider.docs_changed_at is None


def test_no_changes_during_a_delivery(api, ready_order, area) -> None:
    from orders.models import Order

    rider = make_rider(area)
    Order.objects.filter(pk=ready_order.pk).update(rider=rider, status="with_rider")
    response = api(rider.user).post(
        photo_url("license"), {"photo": upload()}, format="multipart"
    )
    assert response.status_code == 409
    assert response.json()["code"] == "busy"
    rider.refresh_from_db()
    assert rider.status == "approved"


def test_an_open_offer_is_passed_on(api, ready_order, area) -> None:
    from riders.models import Offer

    rider = make_rider(area)
    first = offer(ready_order)
    assert first.rider_id == rider.pk
    api(rider.user).post(photo_url("license"), {"photo": upload()}, format="multipart")
    first.refresh_from_db()
    assert first.result != Offer.Result.PENDING


def test_only_approved_riders_accept(ready_order, area) -> None:
    from riders.dispatch import OfferError, accept_offer
    from riders.models import Rider

    rider = make_rider(area)
    first = offer(ready_order)
    Rider.objects.filter(pk=rider.pk).update(status="pending", online=False)
    rider.refresh_from_db()
    with pytest.raises(OfferError) as error:
        accept_offer(first, rider)
    assert error.value.code == "not_approved"

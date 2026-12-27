"""UI57: a disabled account can still reach Openow customer service.

Riders and shops keep their own support thread. A disabled customer is not
signed in, so the sign-in refusal (after a correct code) carries a short-lived
token that opens their own customer-service thread.
"""

from __future__ import annotations

import pytest

from .conftest import make_user

URL = "/api/auth/locked-support"


@pytest.fixture
def disabled_customer(set_settings):
    from accounts.models import Account

    user = make_user("customer")
    Account.objects.filter(pk=user.account.pk).update(
        status="disabled", disabled_reason="Fake orders"
    )
    user.account.refresh_from_db()
    return user


def token_for(account) -> str:
    from accounts.locked_support import make_token

    return make_token(account)


def test_sign_in_refusal_carries_a_support_token(
    api, disabled_customer, monkeypatch
) -> None:
    from accounts import services

    sent: list[dict] = []
    monkeypatch.setattr(services, "queue_sms", lambda **kw: sent.append(kw))
    local = "0" + disabled_customer.account.mobile[3:]
    api().post("/api/auth/code", {"mobile": local}, format="json")
    reply = api().post(
        "/api/auth/verify", {"mobile": local, "code": sent[-1]["code"]}, format="json"
    )
    assert reply.status_code == 403
    token = reply.json()["support_token"]
    assert api().get(URL, {"token": token}).status_code == 200


def test_wrong_code_gives_no_token(api, disabled_customer, monkeypatch) -> None:
    from accounts import services

    monkeypatch.setattr(services, "queue_sms", lambda **kw: None)
    local = "0" + disabled_customer.account.mobile[3:]
    api().post("/api/auth/code", {"mobile": local}, format="json")
    reply = api().post(
        "/api/auth/verify", {"mobile": local, "code": "000000"}, format="json"
    )
    assert "support_token" not in reply.json()


def test_customer_messages_openow_and_admin_sees_a_customer_thread(
    api, disabled_customer
) -> None:
    token = token_for(disabled_customer.account)
    sent = api().post(
        URL, {"token": token, "body": "Please check my account"}, format="json"
    )
    assert sent.status_code == 201, sent.content
    chat = api().get(URL, {"token": token}).json()
    assert [m["body"] for m in chat["messages"]] == ["Please check my account"]

    admin = make_user("admin")
    rows = api(admin).get("/api/admin/inbox/threads").json()
    row = next(r for r in rows if r["party_kind"] == "customer")
    assert row["party_id"] == disabled_customer.account.pk
    reply = api(admin).post(
        f"/api/admin/inbox/threads/{row['id']}/messages",
        {"body": "We are looking"},
        format="json",
    )
    assert reply.status_code == 201
    chat = api().get(URL, {"token": token}).json()
    assert [m["side"] for m in chat["messages"]] == ["party", "admin"]


def test_bad_or_stale_tokens_are_refused(api, disabled_customer) -> None:
    from accounts.models import Account

    assert api().get(URL, {"token": "nonsense"}).status_code == 403
    token = token_for(disabled_customer.account)
    Account.objects.filter(pk=disabled_customer.account.pk).update(status="active")
    assert (
        api().post(URL, {"token": token, "body": "hi"}, format="json").status_code
        == 403
    )


def test_messages_are_limited(api, disabled_customer, monkeypatch) -> None:
    from accounts import locked_support

    monkeypatch.setattr(locked_support, "PER_DAY", 2)
    token = token_for(disabled_customer.account)
    assert (
        api().post(URL, {"token": token, "body": ""}, format="json").status_code == 400
    )
    assert (
        api().post(URL, {"token": token, "body": "x" * 1001}, format="json").status_code
        == 400
    )
    assert (
        api().post(URL, {"token": token, "body": "one"}, format="json").status_code
        == 201
    )
    assert (
        api().post(URL, {"token": token, "body": "two"}, format="json").status_code
        == 201
    )
    assert (
        api().post(URL, {"token": token, "body": "three"}, format="json").status_code
        == 429
    )


def test_disabled_rider_can_still_write_support(api, area) -> None:
    from riders.models import Rider

    rider = Rider.objects.create(
        user=make_user("rider"), area=area, status="disabled", name="Juan"
    )
    reply = api(rider.user).post(
        "/api/support-chat?as=rider", {"body": "Why?"}, format="json"
    )
    assert reply.status_code == 201

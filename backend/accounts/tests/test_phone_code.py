"""Sign in with a phone number and a text code (S1-10.1).

Rules:
- Any valid PH mobile number may ask for a 6-digit code; it is sent by SMS
  and expires after otp_expiry_minutes.
- The right code signs the number in (creating a customer account the first
  time) and the session lasts session_days.
- otp_max_attempts wrong codes block the number for otp_block_minutes.
- A new code cannot be requested again before otp_resend_seconds.
- The responses never echo a phone number or a code back.
"""

from __future__ import annotations

import re
from datetime import timedelta

import pytest

CODE_URL = "/api/auth/code"
VERIFY_URL = "/api/auth/verify"
LOGOUT_URL = "/api/auth/logout"
ME_URL = "/api/auth/me"


def request_code(api, mobile):
    return api().post(CODE_URL, {"mobile": mobile}, format="json")


def last_code(sent_sms) -> str:
    return sent_sms[-1]["code"]


def international(mobile: str) -> str:
    return "+63" + mobile[1:]


@pytest.mark.parametrize(
    "number,normalized",
    [
        ("09171234567", "+639171234567"),
        ("+639171234567", "+639171234567"),
        ("639171234567", "+639171234567"),
        ("0917 123 4567", "+639171234567"),
        ("0917-123-4567", "+639171234567"),
    ],
)
def test_normalize_mobile_accepts_ph_formats(number, normalized) -> None:
    from accounts.phone import normalize_mobile

    assert normalize_mobile(number) == normalized


@pytest.mark.parametrize("number", ["", "12345", "08171234567", "+12025550123"])
def test_normalize_mobile_rejects_other_numbers(number) -> None:
    from accounts.phone import InvalidMobile, normalize_mobile

    with pytest.raises(InvalidMobile):
        normalize_mobile(number)


def test_request_code_sends_sms(api, set_settings, sent_sms, mobile) -> None:
    response = request_code(api, mobile)

    assert response.status_code == 202, response.content
    assert response.json() == {"expires_in_seconds": 300, "resend_in_seconds": 60}
    assert len(sent_sms) == 1
    code = last_code(sent_sms)
    assert len(code) == 6 and code.isdigit()
    assert sent_sms[0]["to"] == international(mobile)
    assert code in sent_sms[0]["message"]
    assert "Openow" in sent_sms[0]["message"]
    assert mobile not in response.content.decode()


def test_request_code_rejects_invalid_number(api, set_settings, sent_sms) -> None:
    response = request_code(api, "12345")

    assert response.status_code == 400
    assert sent_sms == []


def test_resend_waits_for_the_timer(api, set_settings, sent_sms, mobile) -> None:
    assert request_code(api, mobile).status_code == 202
    response = request_code(api, mobile)

    assert response.status_code == 429
    assert response.json()["code"] == "resend_too_soon"
    assert len(sent_sms) == 1
    # UI70: the person sees how long to wait.
    body = response.json()
    assert 1 <= body["retry_in_seconds"] <= 60
    assert re.fullmatch(r"Wait \d+ seconds? before asking again\.", body["detail"])


def test_resend_allowed_after_the_timer(api, set_settings, sent_sms, mobile) -> None:
    set_settings(otp_resend_seconds=0)

    assert request_code(api, mobile).status_code == 202
    assert request_code(api, mobile).status_code == 202
    assert len(sent_sms) == 2


def test_verify_code_signs_in(api, set_settings, sent_sms, mobile) -> None:
    from accounts.models import Account

    request_code(api, mobile)
    client = api()
    response = client.post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )

    assert response.status_code == 200, response.content
    assert response.json()["role"] == "customer"
    account = Account.objects.get(mobile=international(mobile))
    assert account.verified_at is not None
    me = client.get(ME_URL)
    assert me.status_code == 200
    assert me.json()["role"] == "customer"
    assert me.json()["mobile"] == international(mobile)


def test_verify_reuses_the_existing_account(
    api, set_settings, sent_sms, mobile
) -> None:
    from accounts.models import Account

    set_settings(otp_resend_seconds=0)
    for _ in range(2):
        request_code(api, mobile)
        api().post(
            VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
        )

    assert Account.objects.filter(mobile=international(mobile)).count() == 1


def test_code_works_only_once(api, set_settings, sent_sms, mobile) -> None:
    request_code(api, mobile)
    body = {"mobile": mobile, "code": last_code(sent_sms)}

    assert api().post(VERIFY_URL, body, format="json").status_code == 200
    second = api().post(VERIFY_URL, body, format="json")
    assert second.status_code == 400
    assert second.json()["code"] == "invalid_code"


def test_verify_without_a_code_requested(api, set_settings, mobile) -> None:
    response = api().post(
        VERIFY_URL, {"mobile": mobile, "code": "123456"}, format="json"
    )

    assert response.status_code == 400
    assert response.json()["code"] == "invalid_code"


def test_verify_rejects_a_malformed_request(api, set_settings) -> None:
    response = api().post(VERIFY_URL, {"mobile": "1", "code": "12"}, format="json")

    assert response.status_code == 400


def test_code_expires(api, set_settings, sent_sms, mobile) -> None:
    from django.utils import timezone

    from accounts.models import PhoneCode

    request_code(api, mobile)
    PhoneCode.objects.filter(mobile=international(mobile)).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )

    response = api().post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )
    assert response.status_code == 400
    assert response.json()["code"] == "invalid_code"


def test_expiry_read_from_settings(api, set_settings, sent_sms, mobile) -> None:
    from accounts.models import PhoneCode

    set_settings(otp_expiry_minutes=2)
    response = request_code(api, mobile)

    assert response.json()["expires_in_seconds"] == 120
    code = PhoneCode.objects.get(mobile=international(mobile))
    assert (code.expires_at - code.created_at) == timedelta(minutes=2)


def test_too_many_attempts_blocked(api, set_settings, sent_sms, mobile) -> None:
    request_code(api, mobile)
    right = last_code(sent_sms)
    wrong = "000000" if right != "000000" else "111111"

    for _ in range(5):
        response = api().post(
            VERIFY_URL, {"mobile": mobile, "code": wrong}, format="json"
        )
        assert response.status_code == 400

    blocked = api().post(VERIFY_URL, {"mobile": mobile, "code": right}, format="json")
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "too_many_attempts"
    set_settings(otp_resend_seconds=0)
    assert request_code(api, mobile).status_code == 429


def test_block_ends_after_otp_block_minutes(
    api, set_settings, sent_sms, mobile
) -> None:
    from django.utils import timezone

    from accounts.models import PhoneCodeAttempt

    set_settings(otp_resend_seconds=0)
    request_code(api, mobile)
    for _ in range(5):
        api().post(VERIFY_URL, {"mobile": mobile, "code": "999999"}, format="json")
    PhoneCodeAttempt.objects.filter(mobile=international(mobile)).update(
        created_at=timezone.now() - timedelta(minutes=16)
    )

    assert request_code(api, mobile).status_code == 202


def test_session_length_from_settings(api, set_settings, sent_sms, mobile) -> None:
    set_settings(session_days=7)
    request_code(api, mobile)
    client = api()
    client.post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )

    assert client.session.get_expiry_age() == 7 * 24 * 60 * 60


def test_sign_in_is_audited(api, set_settings, sent_sms, mobile) -> None:
    from accounts.models import Account
    from audit.models import AuditLog

    request_code(api, mobile)
    api().post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )

    account = Account.objects.get(mobile=international(mobile))
    whats = set(
        AuditLog.objects.filter(target_id=str(account.pk)).values_list(
            "what", flat=True
        )
    )
    assert {"account.created", "account.signed_in"} <= whats


def test_disabled_account_cannot_sign_in(api, set_settings, sent_sms, mobile) -> None:
    from accounts.models import Account

    request_code(api, mobile)
    api().post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )
    Account.objects.filter(mobile=international(mobile)).update(status="disabled")
    set_settings(otp_resend_seconds=0)
    request_code(api, mobile)

    response = api().post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )
    assert response.status_code == 403
    assert response.json()["code"] == "account_disabled"


def test_logout_ends_the_session(api, set_settings, sent_sms, mobile) -> None:
    request_code(api, mobile)
    client = api()
    client.post(
        VERIFY_URL, {"mobile": mobile, "code": last_code(sent_sms)}, format="json"
    )

    assert client.post(LOGOUT_URL).status_code == 204
    assert client.get(ME_URL).status_code == 403


def test_me_requires_sign_in(api, set_settings) -> None:
    assert api().get(ME_URL).status_code == 403


def test_auth_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    for path, method in [
        (CODE_URL, "POST"),
        (VERIFY_URL, "POST"),
        (LOGOUT_URL, "POST"),
        (ME_URL, "GET"),
    ]:
        assert schema[path][method] is not None

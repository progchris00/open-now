"""C7: the customer's own profile: name, saved addresses, number, delete.

Deleting keeps what accounting and disputes need (orders, cash records) with
the name replaced by "Deleted customer". Blocks are tied to the number, so
deleting never escapes one.
"""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import Account, Address, PhoneCodeAttempt
from .phone import normalize_mobile
from .services import _blocked, request_code, spend_code

RECENT_SIGN_IN = timedelta(minutes=10)
DELETED_NAME = "Deleted customer"


class ProfileError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


@transaction.atomic
def save_address(user, values: dict, address: Address | None = None) -> Address:
    if address is None:
        limit = int(get_setting("saved_addresses_max"))
        if Address.objects.filter(user=user).count() >= limit:
            raise ProfileError(
                "address_limit", f"You can save up to {limit} addresses.", 409
            )
        address = Address(user=user)
    for key, value in values.items():
        setattr(address, key, value)
    first = not Address.objects.filter(user=user).exclude(pk=address.pk).exists()
    if first:
        address.is_default = True
    address.save()
    if address.is_default:
        Address.objects.filter(user=user).exclude(pk=address.pk).update(
            is_default=False
        )
    return address


def _recently_signed_in(account: Account) -> bool:
    account.refresh_from_db(fields=["verified_at"])
    return bool(
        account.verified_at and timezone.now() - account.verified_at <= RECENT_SIGN_IN
    )


def _new_number(account: Account, raw: str, *, stepped_up: bool = False) -> str:
    try:
        mobile = normalize_mobile(raw)
    except ValueError as error:
        raise ProfileError("invalid_mobile", str(error)) from error
    if not stepped_up and not _recently_signed_in(account):
        raise ProfileError("sign_in_again", "Sign in again to change your number.", 403)
    if Account.objects.filter(mobile=mobile).exists():
        raise ProfileError("mobile_taken", "Another account uses that number.", 409)
    return mobile


def send_number_code(account: Account, raw: str, *, stepped_up: bool = False):
    mobile = _new_number(account, raw, stepped_up=stepped_up)
    from .services import SignInError

    try:
        return request_code(mobile)
    except SignInError as error:
        raise ProfileError(error.code, str(error), 429) from error


def change_number(
    account: Account, raw: str, code: str, *, stepped_up: bool = False
) -> Account:
    mobile = _new_number(account, raw, stepped_up=stepped_up)
    if _blocked(mobile):
        raise ProfileError("too_many_attempts", "Too many wrong codes. Try later.", 429)
    with transaction.atomic():
        ok = spend_code(mobile, code)
        if ok:
            before = account.mobile
            account.mobile = mobile
            account.save(update_fields=["mobile"])
            account.user.username = mobile
            account.user.save(update_fields=["username"])
            if account.role == Account.Role.ADMIN:
                # UI8-8: the old number always hears about it.
                from .admin_alerts import number_changed

                number_changed(before, mobile)
            record(
                who=account.user,
                what="account.mobile_changed",
                target=account,
                before={"mobile": before},
                after={"mobile": mobile},
            )
    if not ok:
        PhoneCodeAttempt.objects.create(mobile=mobile)
        raise ProfileError("invalid_code", "That code is wrong or has expired.")
    return account


@transaction.atomic
def delete_account(account: Account) -> None:
    """Anonymise the account; the number is free for a fresh account."""
    from catalog.models import CustomerPreference
    from orders.models import OPEN_STATUSES, Order

    user = account.user
    if Order.objects.filter(customer=user, status__in=OPEN_STATUSES).exists():
        raise ProfileError("order_open", "Finish or cancel your open order first.", 409)
    number = account.mobile
    Address.objects.filter(user=user).delete()
    CustomerPreference.objects.filter(user=user).delete()
    Order.objects.filter(customer=user).update(customer_name=DELETED_NAME)
    account.name = ""
    account.mobile = f"x{account.pk}"[:13]
    account.status = Account.Status.DISABLED
    account.save(update_fields=["name", "mobile", "status"])
    user.username = f"deleted-{user.pk}"
    user.is_active = False
    user.save(update_fields=["username", "is_active"])
    # The audit keeps only the account id; the old number is not repeated.
    record(
        who=None,
        what="account.deleted",
        target=account,
        before={"had_number": bool(number)},
    )


# UI8-2: an admin proves it is them with the authenticator before the number
# changes; the proof lasts 10 minutes (one code, never reused).
STEP_UP_SECONDS = 600


def _step_up_key(account: Account) -> str:
    return f"number-step-up:{account.user_id}"


def admin_step_up(account: Account, code: str | None) -> None:
    from django.core.cache import cache

    from .models import AdminAuthenticator
    from .totp import matching_step

    if not code:
        raise ProfileError(
            "authenticator_needed", "Enter the code from your authenticator app.", 403
        )
    authenticator = AdminAuthenticator.objects.filter(user_id=account.user_id).first()
    step = (
        matching_step(authenticator.secret, code, after=authenticator.last_step)
        if authenticator and authenticator.confirmed_at
        else None
    )
    if step is None:
        raise ProfileError(
            "authenticator_wrong", "That authenticator code is not right.", 403
        )
    authenticator.last_step = step
    authenticator.save(update_fields=["last_step"])
    cache.set(_step_up_key(account), True, STEP_UP_SECONDS)


def admin_stepped_up(account: Account) -> bool:
    from django.core.cache import cache

    return bool(cache.get(_step_up_key(account)))


def end_step_up(account: Account) -> None:
    from django.core.cache import cache

    cache.delete(_step_up_key(account))

"""A6: staff accounts for a shop.

Admins add managers and staff by mobile number; the person signs in with
their own number and SMS code (no password is ever created or handed over),
so every action is traced to one person. The owner sees the list and can
disable someone at once (membership is checked on every request).
"""

from __future__ import annotations

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction

from accounts.models import Account
from accounts.phone import normalize_mobile
from audit.log import record
from catalog.models import Shop, ShopMember
from settings_store.cache import get_setting


class StaffError(Exception):
    """code: staff_limit | already_staff | invalid_mobile | not_allowed"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    # N1: the same news, in the app.
    from notifications.services import from_sms

    from_sms(to=to, message=message, event_key=event_key, template=template)
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=template, message=message
        ),
        robust=True,
    )


def _account_for(mobile: str, name: str) -> Account:
    account = Account.objects.filter(mobile=mobile).select_related("user").first()
    if account is None:
        user = get_user_model().objects.create_user(username=mobile)
        user.set_unusable_password()
        user.save(update_fields=["password"])
        account = Account.objects.create(user=user, mobile=mobile, name=name)
    elif not account.name:
        account.name = name
        account.save(update_fields=["name"])
    return account


@transaction.atomic
def add_staff(shop: Shop, *, mobile: str, name: str, role: str, by) -> ShopMember:
    try:
        mobile = normalize_mobile(mobile)
    except ValueError as error:
        raise StaffError("invalid_mobile", str(error)) from error
    if role not in (ShopMember.Role.MANAGER, ShopMember.Role.STAFF):
        raise StaffError("not_allowed", "Staff are managers or staff.")
    Shop.objects.select_for_update().get(pk=shop.pk)
    count = shop.members.filter(active=True).exclude(role=ShopMember.Role.OWNER).count()
    if count >= int(get_setting("shop_staff_max")):
        raise StaffError("staff_limit", "This shop already has the most staff allowed.")
    account = _account_for(mobile, name.strip())
    if account.role == Account.Role.ADMIN:
        raise StaffError("not_allowed", "Admin accounts can't be shop staff.")
    if ShopMember.objects.filter(user=account.user, active=True).exists():
        raise StaffError("already_staff", "This number already works at a shop.")
    member, _ = ShopMember.objects.update_or_create(
        shop=shop,
        user=account.user,
        defaults={"role": role, "active": True, "added_by": by},
    )
    record(
        who=by,
        what="shop.staff_added",
        target=shop,
        after={"member": member.pk, "mobile": mobile, "role": role},
    )
    site = getattr(settings, "SITE_URL", "").rstrip("/")
    queue_sms(
        to=mobile,
        message=(
            f"Openow: you were added to {shop.name} as {role}. Sign in with this "
            f"number at {site}/merchant"
        ),
        event_key=f"shop:{shop.pk}:staff:{member.pk}:{member.created_at:%Y%m%d%H%M%S}",
        template="shop_staff_invite",
    )
    return member


@transaction.atomic
def change_member(member: ShopMember, *, by, active=None, role=None) -> ShopMember:
    if member.role == ShopMember.Role.OWNER:
        raise StaffError("not_allowed", "The owner can't be changed here.")
    before = {"active": member.active, "role": member.role}
    if active is not None:
        if (
            active
            and ShopMember.objects.filter(user=member.user, active=True)
            .exclude(pk=member.pk)
            .exists()
        ):
            raise StaffError("already_staff", "This person already works at a shop.")
        member.active = active
    if role is not None:
        if role not in (ShopMember.Role.MANAGER, ShopMember.Role.STAFF):
            raise StaffError("not_allowed", "Staff are managers or staff.")
        member.role = role
    member.save(update_fields=["active", "role"])
    record(
        who=by,
        what="shop.staff_changed",
        target=member.shop,
        before={"member": member.pk, **before},
        after={"member": member.pk, "active": member.active, "role": member.role},
    )
    return member

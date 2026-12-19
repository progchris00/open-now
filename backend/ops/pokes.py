"""UI15-5: poke a shop that hasn't answered today's check-in.

The owner and active managers get an in-app notification (and a text when
poke_sms_enabled is on); the merchant app pops up the check-in on its next
refresh. One poke per shop per poke_cooldown_minutes; never after the shop
has answered. Audited.
"""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from audit.log import record
from catalog.hours import checkin_on, local_now
from catalog.models import Shop, ShopMember, ShopPoke
from notifications.services import notify
from settings_store.cache import get_setting
from shops.services import queue_sms

TITLE = "Openow is asking: are you open today?"
BODY = "Answer today's check-in so customers know if they can order."


class PokeError(Exception):
    def __init__(self, code: str, message: str, status: int):
        super().__init__(message)
        self.code = code
        self.status = status


def next_poke_at(shop: Shop):
    last = shop.pokes.order_by("-created_at").first()
    if last is None:
        return None
    return last.created_at + timedelta(
        minutes=int(get_setting("poke_cooldown_minutes"))
    )


def check(shop: Shop) -> None:
    if checkin_on(shop, local_now().date()) is not None:
        raise PokeError(
            "already_checked_in", f"{shop.name} already answered today.", 409
        )
    when = next_poke_at(shop)
    if when and when > timezone.now():
        minutes = max(1, int((when - timezone.now()).total_seconds() // 60) + 1)
        raise PokeError(
            "poke_too_soon", f"Poked recently. Try again in {minutes} min.", 429
        )


@transaction.atomic
def poke(shop: Shop, *, by) -> ShopPoke:
    check(shop)
    item = ShopPoke.objects.create(shop=shop, by=by)
    people = {shop.owner}
    people |= {
        m.user
        for m in ShopMember.objects.filter(
            shop=shop, active=True, role=ShopMember.Role.MANAGER
        ).select_related("user")
    }
    for user in people:
        notify(user, kind="checkin_poke", title=TITLE, body=BODY, link="/merchant")
    if get_setting("poke_sms_enabled"):
        mobile = getattr(getattr(shop.owner, "account", None), "mobile", "")
        if mobile:
            queue_sms(
                to=mobile,
                message=(
                    "Openow: are you open today? Open the app and answer "
                    f"the check-in for {shop.name}."
                ),
                event_key=f"poke:{item.pk}",
                template="checkin_poke",
            )
    record(who=by, what="shop.poked", target=shop, after={"poke": item.pk})
    return item


def poke_many(shops, *, by) -> tuple[list[int], int]:
    poked, skipped = [], 0
    for shop in shops:
        try:
            poke(shop, by=by)
            poked.append(shop.pk)
        except PokeError:
            skipped += 1
    return poked, skipped


def answered(shop: Shop) -> None:
    """The shop answered today's check-in: its open pokes are done."""
    shop.pokes.filter(answered_at__isnull=True).update(answered_at=timezone.now())


def open_poke_at(shop: Shop):
    """When today's unanswered poke came (None when there isn't one)."""
    start = local_now().replace(hour=0, minute=0, second=0, microsecond=0)
    last = shop.pokes.filter(answered_at__isnull=True, created_at__gte=start).first()
    return last.created_at if last else None

"""M6: the shop's documents, its profile edits and how complete it is.

Required items block approval; recommended ones are shown, not enforced.
Documents are reviewed one by one by an admin (reject needs a reason).
"""

from __future__ import annotations

from datetime import date, timedelta

from django.db import transaction
from django.utils import timezone

from audit.log import record
from catalog.models import Shop, ShopDocument
from settings_store.cache import get_setting

from .services import queue_sms


class DocumentError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def latest(shop: Shop) -> dict[str, ShopDocument]:
    """The newest document of each kind."""
    found: dict[str, ShopDocument] = {}
    for doc in shop.documents.order_by("-created_at", "-pk"):
        found.setdefault(doc.kind, doc)
    return found


def _approved(docs: dict[str, ShopDocument], kinds) -> bool:
    return any(docs.get(kind) and docs[kind].status == "approved" for kind in kinds)


def progress(shop: Shop) -> list[dict]:
    from catalog.areas import contains

    docs = latest(shop)
    products = shop.products.filter(archived=False)
    available = products.filter(available=True).count()
    with_photo = sum(1 for product in products if product.photo or product.photo_url)
    owner_name = getattr(getattr(shop.owner, "account", None), "name", "") or ""
    item = lambda key, label, done, required, link: {  # noqa: E731
        "key": key,
        "label": label,
        "done": bool(done),
        "required": required,
        "link": link,
    }
    return [
        item("name", "Shop name", shop.name, True, "/merchant/profile"),
        item("owner_name", "Owner name", owner_name, True, "/merchant/profile"),
        item("category", "Category", shop.category_id, True, "/merchant/profile"),
        item(
            "address",
            "Pickup address and map pin",
            shop.barangay and shop.location and contains(shop.area, shop.location),
            True,
            "/merchant/profile",
        ),
        item(
            "owner_id",
            "Owner's ID approved",
            _approved(docs, ["owner_id"]),
            True,
            "/merchant/profile#documents",
        ),
        item(
            "business_document",
            "Business document approved",
            _approved(docs, ShopDocument.BUSINESS),
            True,
            "/merchant/profile#documents",
        ),
        item(
            "hours",
            "Store hours",
            shop.hours.filter(closed=False, opens__isnull=False).exists(),
            True,
            "/merchant/hours",
        ),
        item(
            "products",
            f"At least {int(get_setting('shop_min_products'))} products",
            available >= int(get_setting("shop_min_products")),
            True,
            "/merchant/products",
        ),
        item("cover_photo", "Cover photo", shop.photo, False, "/merchant/hours"),
        item(
            "description", "Description", shop.description, False, "/merchant/profile"
        ),
        item(
            "product_photos",
            "Photos on most products",
            products.exists() and with_photo >= 0.8 * products.count(),
            False,
            "/merchant/products",
        ),
        item(
            "staff",
            "Staff added",
            shop.members.exclude(role="owner").exists(),
            False,
            "/merchant/hours",
        ),
    ]


# Hours and products are set after approval (the merchant pages open then).
# The owner's name is asked for on the profile, not at sign-up, so it is
# required for a complete profile but does not hold up approval.
APPROVAL_KEYS = (
    "name",
    "category",
    "address",
    "owner_id",
    "business_document",
)


def missing_for_approval(shop: Shop) -> list[str]:
    return [
        row["key"]
        for row in progress(shop)
        if row["key"] in APPROVAL_KEYS and not row["done"]
    ]


@transaction.atomic
def upload_document(shop: Shop, *, kind: str, upload, expires_on, by) -> ShopDocument:
    from core.images import ImageError, compress

    try:
        content, extension = compress(
            upload, "document", max_mb=float(get_setting("id_photo_max_mb"))
        )
    except ImageError as error:
        raise DocumentError(error.code, str(error)) from error
    doc = ShopDocument(shop=shop, kind=kind, expires_on=expires_on)
    doc.file.save(f"shop-{shop.pk}-{kind}{extension}", content, save=False)
    doc.save()
    record(
        who=by,
        what="shop.document_added",
        target=shop,
        after={"document": doc.pk, "kind": kind},
    )
    return doc


@transaction.atomic
def review_document(
    doc: ShopDocument, *, approve: bool, reason: str, by
) -> ShopDocument:
    if not approve and not reason.strip():
        raise DocumentError("reason_required", "Say why the document is rejected.")
    before = doc.status
    doc.status = "approved" if approve else "rejected"
    doc.reason = "" if approve else reason.strip()
    doc.reviewed_by = by
    doc.reviewed_at = timezone.now()
    doc.save(update_fields=["status", "reason", "reviewed_by", "reviewed_at"])
    from notifications.services import notify

    notify(
        doc.shop.owner,
        kind="document_reviewed",
        title=f"{doc.get_kind_display()} {doc.get_status_display().lower()}",
        body=doc.reason or "Thank you, it is approved.",
        link="/merchant/profile#documents",
    )
    record(
        who=by,
        what="shop.document_reviewed",
        target=doc.shop,
        before={"document": doc.pk, "status": before},
        after={"document": doc.pk, "status": doc.status, "reason": doc.reason},
    )
    return doc


class ProfileError(Exception):
    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field


@transaction.atomic
def update_profile(shop: Shop, changes: dict, *, by) -> Shop:
    from catalog.areas import contains, point

    before = {"name": shop.name, "pin": [shop.location.y, shop.location.x]}
    if "latitude" in changes or "longitude" in changes:
        where = point(
            changes.get("latitude", shop.location.y),
            changes.get("longitude", shop.location.x),
        )
        if not contains(shop.area, where):
            raise ProfileError("pin", "The pin must stay inside your service area.")
        shop.location = where
        record(
            who=by,
            what="shop.pin_moved",
            target=shop,
            before={"pin": before["pin"]},
            after={"pin": [where.y, where.x]},
        )
    name = changes.get("name", "").strip()
    if name and name != shop.name:
        if shop.status == Shop.Status.PENDING:
            shop.name = name
        else:
            # An approved shop's new name waits for an admin.
            shop.pending_name = name
        record(
            who=by,
            what="shop.name_requested",
            target=shop,
            before={"name": before["name"]},
            after={"name": name},
        )
    for key in ("description", "barangay", "street", "landmark", "has_storefront"):
        if key in changes:
            setattr(shop, key, changes[key])
    # UI15-3: a chosen PSGC barangay also sets the barangay text.
    if changes.get("place") is not None:
        shop.place = changes["place"]
        shop.barangay = changes["place"].name
    shop.save()
    return shop


@transaction.atomic
def decide_name(shop: Shop, *, approve: bool, by) -> Shop:
    if not shop.pending_name:
        return shop
    before = shop.name
    if approve:
        shop.name = shop.pending_name
    requested = shop.pending_name
    shop.pending_name = ""
    shop.save(update_fields=["name", "pending_name"])
    record(
        who=by,
        what="shop.name_decided",
        target=shop,
        before={"name": before},
        after={"name": shop.name, "requested": requested, "approved": approve},
    )
    return shop


def _reminder_days() -> list[int]:
    raw = str(get_setting("document_reminder_days") or "")
    return sorted({int(part) for part in raw.split(",") if part.strip().isdigit()})


def check_expiry(today: date | None = None) -> int:
    """Remind before documents expire; pause shops past the grace period.
    Only the newest approved document of each kind counts."""
    today = today or timezone.localdate()
    grace = int(get_setting("document_grace_days"))
    days = _reminder_days()
    acted = 0
    for shop in Shop.objects.filter(documents__expires_on__isnull=False).distinct():
        for doc in latest(shop).values():
            if doc.status != "approved" or doc.expires_on is None:
                continue
            left = (doc.expires_on - today).days
            sent = {int(d) for d in doc.reminded.split(",") if d}
            due = [d for d in days if left <= d and d not in sent and left >= 0]
            if due:
                sent.update(due)
                doc.reminded = ",".join(str(d) for d in sorted(sent))
                doc.save(update_fields=["reminded"])
                queue_sms(
                    to=shop.owner.account.mobile,
                    message=(
                        f"Openow: your {doc.get_kind_display()} for {shop.name} "
                        f"expires on {doc.expires_on:%b %d, %Y}. Upload a new one "
                        "in your shop profile."
                    ),
                    event_key=f"shop_doc:{doc.pk}:expiry:{min(due)}",
                    template="shop_document_expiry",
                )
                acted += 1
            if (
                today > doc.expires_on + timedelta(days=grace)
                and shop.status == Shop.Status.APPROVED
            ):
                Shop.objects.filter(pk=shop.pk).update(status=Shop.Status.PAUSED)
                shop.status = Shop.Status.PAUSED
                record(
                    who=None,
                    what="shop.paused_document_expired",
                    target=shop,
                    before={"status": "approved"},
                    after={"status": "paused"},
                )
                acted += 1
    return acted

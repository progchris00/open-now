"""What each admin setting does, in plain words (audit R3).

Shown under each setting on the admin Settings page. Money is in pesos;
times are as named. Keep one entry per seeded setting
(settings_store.tests checks it).
"""

DESCRIPTIONS: dict[str, str] = {
    "poke_sms_enabled": (
        "Also text the shop when an admin pokes it to check in (SMS costs money)."
    ),
    "poke_cooldown_minutes": "Minutes before the same shop can be poked again.",
    "chat_sms_enabled": (
        "Text people about chat messages they haven't read (SMS costs money)."
    ),
    "chat_sms_after_minutes": (
        "Minutes a chat message stays unread before a text is sent."
    ),
    "chat_sms_cooldown_minutes": (
        "At most one chat text per conversation in this many minutes."
    ),
    "chat_keep_days": (
        "Days chat messages are kept; messages of an open complaint are kept longer."
    ),
    "tier_window_days": "Days of delivered orders that count toward a customer's tier.",
    "tier_silver_orders": "Counted delivered orders needed for Silver.",
    "tier_gold_orders": "Counted delivered orders needed for Gold.",
    "tier_diamond_orders": (
        "Counted delivered orders needed for Diamond (account 90+ days, no strike)."
    ),
    "tier_min_order_value": "Smallest items total (PHP) of an order that counts.",
    "strike_days": "Days a strike lasts; each active strike drops the tier by one.",
    "strike_cod_off_days": "Days cash on delivery is off after a second active strike.",
    "cod_cap_basic": "Most a Basic customer may pay in cash (PHP).",
    "cod_cap_silver": "Most a Silver customer may pay in cash (PHP).",
    "cod_cap_gold": "Most a Gold customer may pay in cash (PHP).",
    "cod_cap_diamond": "Most a Diamond customer may pay in cash (PHP).",
    "downpayment_percent": "Percent paid online first above the cash limit.",
    "suki_min_peso_per_point": "Balik Suki: fewest pesos of items per point.",
    "suki_max_multiplier": "Balik Suki: the highest extra-points multiplier per tier.",
    "suki_pending_hours": "Hours earned points wait (the complaint window) before use.",
    "suki_points_expire_days": "Days before unused Balik Suki points expire.",
    "suki_wind_down_days": "Days customers may still redeem after a shop leaves.",
    "in_app_directions_enabled": (
        "Riders follow the route on Openow's own map (off: pins only)."
    ),
    "route_cache_seconds": "How long a rider's route is reused before asking again.",
    "area_radius_min_km": "Smallest radius (km) an admin can give an area.",
    "area_radius_max_km": "Largest radius (km) an admin can give an area.",
    "online_payment_enabled": (
        "Lets customers pay online to the shop's own approved QR. Off: cash "
        "on delivery only. Openow never holds the money."
    ),
    "online_pay_minutes": (
        "Minutes a customer has to pay online after the shop accepts; not "
        "paid in time cancels the order for free."
    ),
    "online_confirm_minutes": (
        "Minutes the shop has to check an online payment before admins are alerted."
    ),
    "refund_due_hours": (
        "Hours a shop has to refund a paid order it cancelled; overdue pauses the shop."
    ),
    "service_fee_per_order": "Openow's fee added to every order, in pesos.",
    "subscription_monthly": "A shop's monthly fee after its free months, in pesos.",
    "free_months": (
        "How many months a new shop uses Openow before the first monthly bill."
    ),
    "bill_grace_days": (
        "Days after the month ends before an unpaid monthly bill pauses the shop."
    ),
    "delivery_base_fee": (
        "Delivery fee for 0 km, in pesos; the per-km fee is added to it."
    ),
    "delivery_per_km": (
        "Delivery fee added for each km from the shop to the customer, in pesos."
    ),
    "senior_pwd_discount_percent": (
        "Senior/PWD discount a new shop starts with, in percent; each shop "
        "then sets its own."
    ),
    "senior_pwd_discount_min_percent": (
        "Lowest Senior/PWD discount a shop may set, in percent (20 by law: "
        "RA 9994 and RA 10754)."
    ),
    "return_fee": (
        "Paid to the rider by the shop when a failed delivery is brought back, "
        "in pesos."
    ),
    "limit_new_customer": (
        "A new customer's order total (pesos) above which the shop must call "
        "them before accepting."
    ),
    "limit_regular": (
        "Same as above for a regular customer (after their first delivered order)."
    ),
    "open_orders_new": "How many orders a new customer may have open at once.",
    "open_orders_regular": "How many orders a regular customer may have open at once.",
    "unusual_item_quantity": (
        "An order with at least this many of one item is unusual: the customer "
        "must confirm it before the shop can accept."
    ),
    "unusual_orders_per_hour": (
        "A customer's order is unusual (must be confirmed) when it is at least "
        "their this-many-th order within one hour."
    ),
    "order_code_minutes": (
        "Minutes the customer has to type the SMS code that confirms an order;"
        " the shop sees the order only after that, and an order not confirmed"
        " in time is cancelled for free."
    ),
    "accept_minutes": (
        "Minutes a shop has to accept a new order before it is cancelled."
    ),
    "offer_minutes": (
        "Minutes a rider has to accept an offer before it goes to the next rider."
    ),
    "offer_max_tries": (
        "How many riders an order is offered to before it goes to the admins."
    ),
    "no_rider_cancel_minutes": (
        "Minutes a Ready order waits for a rider before the customer may cancel"
        " for free."
    ),
    "pickup_reassign_minutes": (
        "Not used yet: planned time after Ready before the shop can ask for "
        "another rider."
    ),
    "failed_calls": "Calls the rider must make before marking a delivery failed.",
    "failed_wait_minutes": (
        "Minutes the rider must wait at the door before marking a delivery failed."
    ),
    "approval_target_days": (
        "Days Openow aims to take to approve a new shop (shown to the shop)."
    ),
    "checkin_lead_minutes": (
        "Minutes before opening time when the daily 'Are you open today?' "
        "question appears; until it is answered the shop sees only that question."
    ),
    "delivery_photo_required": (
        "Riders take a photo of the package at the door before Delivered. Turn "
        "off if poor signal stops riders; admins can also mark one delivered."
    ),
    "pickup_photo_max_mb": (
        "Largest proof-of-pickup photo a rider can upload, in MB; it is kept "
        "privately and made smaller."
    ),
    "review_window_days": ("Days after delivery a customer may review the order."),
    "review_min_count": (
        "Reviews a shop needs before its average rating is shown to customers."
    ),
    "discount_id_keep_days": (
        "Days a Senior/PWD ID the customer deleted is kept after its last "
        "order, for disputes, before the photo is removed."
    ),
    "saved_addresses_max": ("Delivery addresses a customer may save in their account."),
    "survey_max_prompts": (
        "Times a skipped welcome survey is offered again (it never blocks "
        "the home page)."
    ),
    "notification_keep_days": (
        "Days read notifications are kept before they are deleted (unread ones stay)."
    ),
    "status_undo_minutes": (
        "Minutes a shop has to undo an order step tapped by mistake (Preparing "
        "or Ready), with a reason. 0 turns undo off."
    ),
    "shop_min_products": (
        "Available products a shop needs before its profile counts as complete."
    ),
    "document_reminder_days": (
        "Days before a shop document expires to text a reminder, comma "
        "separated (e.g. 30,7)."
    ),
    "document_grace_days": (
        "Days after a shop document expires before the shop is paused until a "
        "new one is approved."
    ),
    "shop_staff_max": (
        "Most managers and staff (besides the owner) a shop may have; admins add them."
    ),
    "delivery_fee_round_to": (
        "Round every delivery fee up to this many pesos (1 = whole pesos, "
        "5 = nearest 5 up) so riders don't need centavos; 0 = no rounding."
    ),
    "proof_photo_keep_days": (
        "Days a rider's pickup photo is kept before it is deleted (kept "
        "longer while the order has an open complaint)."
    ),
    "delivery_max_km": (
        "Kilometres from the shop beyond which the checkout map warns the "
        "customer that the pin is far (the order can still be placed)."
    ),
    "product_photo_max_mb": (
        "Largest product or shop photo a merchant can upload, in MB. Photos "
        "are resized to at most 1200 px."
    ),
    "checkin_reminder_minutes": (
        "Minutes before opening time when a shop that has not checked in gets a"
        " reminder text."
    ),
    "first_order_autopause_minutes": (
        "Minutes a shop that did not check in has to answer its first order of "
        "the day before it is paused."
    ),
    "id_photo_max_mb": "Largest ID photo a shop may upload, in MB.",
    "rider_orientation_url": "The orientation video riders watch before going online.",
    "otp_expiry_minutes": "Minutes a texted sign-in code stays valid.",
    "otp_max_attempts": (
        "Wrong codes or passwords allowed before sign-in is blocked for a while."
    ),
    "rider_cash_alert": (
        "Riders carrying this much cash or more are highlighted on the Riders "
        "page, so someone asks them to settle. 0 turns it off. It never stops "
        "orders."
    ),
    "admin_idle_minutes": (
        "Minutes without clicks or typing before an admin is signed out. "
        "Protects computers left signed in."
    ),
    "otp_block_minutes": "Minutes sign-in stays blocked after too many wrong tries.",
    "otp_resend_seconds": "Seconds before a new sign-in code can be requested.",
    "session_days": "Days a person stays signed in on a phone.",
    "sms_max_retries": "How many times a failed text is retried.",
    "sms_retry_backoff_seconds": "Seconds before the first retry of a failed text.",
    "sms_retry_backoff_multiplier": "Each later retry waits this many times longer.",
    "sms_request_timeout_seconds": (
        "Seconds to wait for the SMS provider before trying again."
    ),
    "idempotency_key_days": (
        "Days the server remembers a rider's offline tap so it is never done twice."
    ),
}

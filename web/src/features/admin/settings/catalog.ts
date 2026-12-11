/**
 * A9 Settings catalog (UI3-1): how each server setting is shown.
 *
 * UI14-4: the server's registry (settings_store.registry) is the source of
 * labels, groups and units. Once the settings list loads (useSettings), those
 * win everywhere: the audit log, the activity feed and the search. The
 * entries below are only a fallback for a page shown before the list loads;
 * a key nobody knows still shows, under "Other", with a label made from the key.
 */
import type { LucideIcon } from "lucide-react";
import { Archive, Bike, KeyRound, ReceiptText, ShoppingBag, Store, UsersRound, Wrench } from "lucide-react";

export type GroupId = "orders" | "delivery" | "money" | "customers" | "shops" | "signin" | "data" | "other";

export type SettingGroup = {
  id: GroupId;
  label: string;
  /** One line under the group heading: what these settings control. */
  summary: string;
  icon: LucideIcon;
};

export const GROUPS: SettingGroup[] = [
  { id: "orders", label: "Orders", summary: "Timers and limits from checkout to acceptance.", icon: ShoppingBag },
  { id: "delivery", label: "Delivery & riders", summary: "Fees, offers, failed deliveries and rider tools.", icon: Bike },
  { id: "money", label: "Payments & fees", summary: "Cash limits, online payment and what shops pay.", icon: ReceiptText },
  { id: "customers", label: "Customers & rewards", summary: "Tiers, strikes and Balik Suki points.", icon: UsersRound },
  { id: "shops", label: "Shops", summary: "Check-in, documents, photos, reviews and areas.", icon: Store },
  { id: "signin", label: "Sign-in & messages", summary: "Sign-in codes, sessions, SMS and chat texts.", icon: KeyRound },
  { id: "data", label: "Keeping data", summary: "How long photos, chats and records are kept.", icon: Archive },
  { id: "other", label: "Other", summary: "Settings this page doesn't group yet.", icon: Wrench },
];

/** Settings that are shown but can't be changed here, with the reason. */
export const LOCKED: Record<string, string> = {
  payment_method: "cash on delivery only",
};

type Entry = { group: GroupId; label: string };

/* Labels say what the number is, in the words an admin would use. */
const ENTRIES: Record<string, Entry> = {
  // Orders
  order_code_minutes: { group: "orders", label: "Time to type the order code" },
  accept_minutes: { group: "orders", label: "Time for a shop to accept" },
  limit_new_customer: { group: "orders", label: "Call-first total, new customer" },
  limit_regular: { group: "orders", label: "Call-first total, regular customer" },
  open_orders_new: { group: "orders", label: "Open orders, new customer" },
  open_orders_regular: { group: "orders", label: "Open orders, regular customer" },
  unusual_item_quantity: { group: "orders", label: "Unusual quantity of one item" },
  unusual_orders_per_hour: { group: "orders", label: "Unusual orders in one hour" },
  unusual_confirm_minutes: { group: "orders", label: "Time to confirm an unusual order" },
  status_undo_minutes: { group: "orders", label: "Time to undo an order step" },
  no_rider_cancel_minutes: { group: "orders", label: "Wait for a rider before free cancel" },

  // Delivery & riders
  delivery_base_fee: { group: "delivery", label: "Delivery base fee" },
  delivery_per_km: { group: "delivery", label: "Delivery fee per km" },
  delivery_fee_round_to: { group: "delivery", label: "Round delivery fees up to" },
  delivery_max_km: { group: "delivery", label: "Far-pin warning distance" },
  offer_minutes: { group: "delivery", label: "Time for a rider to accept" },
  offer_max_tries: { group: "delivery", label: "Riders offered before admins" },
  pickup_reassign_minutes: { group: "delivery", label: "Ask for another rider after" },
  failed_calls: { group: "delivery", label: "Calls before a failed delivery" },
  failed_wait_minutes: { group: "delivery", label: "Wait at the door before failing" },
  return_fee: { group: "delivery", label: "Return fee to the rider" },
  in_app_directions_enabled: { group: "delivery", label: "In-app directions" },
  route_cache_seconds: { group: "delivery", label: "Reuse a rider's route for" },
  rider_orientation_url: { group: "delivery", label: "Rider orientation video" },
  pickup_photo_max_mb: { group: "delivery", label: "Largest pickup photo" },

  // Payments & fees
  payment_method: { group: "money", label: "Payment method" },
  online_payment_enabled: { group: "money", label: "Online payment to shop QR" },
  online_pay_minutes: { group: "money", label: "Time to pay online" },
  online_confirm_minutes: { group: "money", label: "Time for a shop to check a payment" },
  refund_due_hours: { group: "money", label: "Time for a shop to refund" },
  downpayment_percent: { group: "money", label: "Online downpayment above cash limit" },
  cod_cap_basic: { group: "money", label: "Cash limit, Basic" },
  cod_cap_silver: { group: "money", label: "Cash limit, Silver" },
  cod_cap_gold: { group: "money", label: "Cash limit, Gold" },
  cod_cap_diamond: { group: "money", label: "Cash limit, Diamond" },
  service_fee_per_order: { group: "money", label: "Service fee per order" },
  subscription_monthly: { group: "money", label: "Shop monthly fee" },
  free_months: { group: "money", label: "Free months for a new shop" },
  bill_grace_days: { group: "money", label: "Grace before an unpaid bill pauses" },

  // Customers & rewards
  tier_window_days: { group: "customers", label: "Tier counting window" },
  tier_min_order_value: { group: "customers", label: "Smallest order that counts" },
  tier_silver_orders: { group: "customers", label: "Orders for Silver" },
  tier_gold_orders: { group: "customers", label: "Orders for Gold" },
  tier_diamond_orders: { group: "customers", label: "Orders for Diamond" },
  strike_days: { group: "customers", label: "How long a strike lasts" },
  strike_cod_off_days: { group: "customers", label: "Cash off after a second strike" },
  suki_min_peso_per_point: { group: "customers", label: "Balik Suki pesos per point" },
  suki_max_multiplier: { group: "customers", label: "Balik Suki top multiplier" },
  suki_pending_hours: { group: "customers", label: "Points wait before use" },
  suki_points_expire_days: { group: "customers", label: "Points expire after" },
  suki_wind_down_days: { group: "customers", label: "Redeem after a shop leaves" },
  saved_addresses_max: { group: "customers", label: "Saved addresses" },
  survey_max_prompts: { group: "customers", label: "Welcome survey re-offers" },

  // Shops
  approval_target_days: { group: "shops", label: "Approval target" },
  checkin_lead_minutes: { group: "shops", label: "Check-in question appears" },
  checkin_reminder_minutes: { group: "shops", label: "Check-in reminder text" },
  first_order_autopause_minutes: { group: "shops", label: "Answer first order before pause" },
  shop_min_products: { group: "shops", label: "Products for a complete profile" },
  shop_staff_max: { group: "shops", label: "Managers and staff per shop" },
  document_reminder_days: { group: "shops", label: "Document expiry reminders" },
  document_grace_days: { group: "shops", label: "Grace after a document expires" },
  id_photo_max_mb: { group: "shops", label: "Largest ID photo" },
  product_photo_max_mb: { group: "shops", label: "Largest product photo" },
  senior_pwd_discount_percent: { group: "shops", label: "Senior/PWD discount, new shop" },
  senior_pwd_discount_min_percent: { group: "shops", label: "Lowest Senior/PWD discount" },
  review_window_days: { group: "shops", label: "Time to review an order" },
  review_min_count: { group: "shops", label: "Reviews before a rating shows" },
  area_radius_min_km: { group: "shops", label: "Smallest area radius" },
  area_radius_max_km: { group: "shops", label: "Largest area radius" },

  // Sign-in & messages
  otp_expiry_minutes: { group: "signin", label: "Sign-in code valid for" },
  otp_max_attempts: { group: "signin", label: "Wrong tries before a block" },
  otp_block_minutes: { group: "signin", label: "Block after too many tries" },
  otp_resend_seconds: { group: "signin", label: "Wait before a new code" },
  session_days: { group: "signin", label: "Stay signed in for" },
  sms_max_retries: { group: "signin", label: "Retries of a failed text" },
  sms_retry_backoff_seconds: { group: "signin", label: "First retry after" },
  sms_retry_backoff_multiplier: { group: "signin", label: "Each retry waits longer by" },
  sms_request_timeout_seconds: { group: "signin", label: "Wait for the SMS provider" },
  chat_sms_enabled: { group: "signin", label: "Text about unread chats" },
  chat_sms_after_minutes: { group: "signin", label: "Text after a chat is unread for" },
  chat_sms_cooldown_minutes: { group: "signin", label: "One chat text per" },

  // Keeping data
  proof_photo_keep_days: { group: "data", label: "Keep pickup photos" },
  discount_id_keep_days: { group: "data", label: "Keep deleted Senior/PWD IDs" },
  notification_keep_days: { group: "data", label: "Keep read notifications" },
  chat_keep_days: { group: "data", label: "Keep chat messages" },
  idempotency_key_days: { group: "data", label: "Remember offline taps" },
};

const PESOS = new Set([
  "limit_new_customer",
  "limit_regular",
  "delivery_base_fee",
  "delivery_per_km",
  "delivery_fee_round_to",
  "return_fee",
  "cod_cap_basic",
  "cod_cap_silver",
  "cod_cap_gold",
  "cod_cap_diamond",
  "service_fee_per_order",
  "subscription_monthly",
  "tier_min_order_value",
  "suki_min_peso_per_point",
]);

/** Keys whose value is a list of days, not one number. */
const PLAIN = new Set(["document_reminder_days"]);

export type Unit = { prefix?: string; suffix?: string };

const SUFFIXES: [string, string][] = [
  ["_minutes", "min"],
  ["_hours", "hours"],
  ["_days", "days"],
  ["_seconds", "sec"],
  ["_months", "months"],
  ["_km", "km"],
  ["_mb", "MB"],
  ["_percent", "%"],
  ["_multiplier", "×"],
];

/** The unit printed beside a value, read from the key's ending. */
type ServerEntry = { key: string; label?: string; group?: string; prefix?: string; suffix?: string };
const SERVER = new Map<string, ServerEntry>();

/** UI14-4: remember the server's labels (called when the settings list loads). */
export function rememberServerSettings(list: ServerEntry[]) {
  for (const s of list) SERVER.set(s.key, s);
}

export function unitOf(key: string): Unit {
  const server = SERVER.get(key);
  if (server && (server.prefix !== undefined || server.suffix !== undefined)) {
    return { ...(server.prefix ? { prefix: server.prefix } : { prefix: "" }), ...(server.suffix ? { suffix: server.suffix } : { suffix: "" }) };
  }
  if (PESOS.has(key)) return { prefix: "₱" };
  if (PLAIN.has(key)) return {};
  const match = SUFFIXES.find(([ending]) => key.endsWith(ending));
  return match ? { suffix: match[1] } : {};
}

/** "brand_new_key" → "Brand new key", for keys the catalog doesn't know. */
function humanize(key: string): string {
  const words = key.replace(/_/g, " ").replace(/\b(sms|otp|cod|pwd|url)\b/g, (word) => word.toUpperCase());
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** UI3-2: every known setting, for the command menu. */
export function knownSettings(): { key: string; label: string; group: GroupId }[] {
  const keys = new Set([...SERVER.keys(), ...Object.keys(ENTRIES)]);
  return [...keys].map((key) => ({ key, ...describeKey(key) }));
}

export function describeKey(key: string): Entry {
  const server = SERVER.get(key);
  if (server?.label) return { group: (server.group as GroupId) || "other", label: server.label };
  return ENTRIES[key] ?? { group: "other", label: humanize(key) };
}

/** A value with its unit, for confirm dialogs and the audit log. */
export function formatValue(key: string, value: unknown): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (value === null || value === undefined || value === "") return "empty";
  const text =
    typeof value === "number"
      ? value.toLocaleString("en-PH", { maximumFractionDigits: 6 })
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  const unit = unitOf(key);
  return `${unit.prefix ?? ""}${text}${unit.suffix ? ` ${unit.suffix}` : ""}`;
}

/** UI3-3: an audit action in words. "order.accepted" → "Order accepted". */
export function auditAction(what: string): string {
  if (what === "setting.value") return "Setting changed";
  const words = what.replaceAll(/[._]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

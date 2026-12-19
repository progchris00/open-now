/**
 * UI7-4 Audit entries in words: the kind of each action (icons, filters),
 * a plain sentence for the dashboard, and the before/after differences.
 * Technical targets ("catalog.shop #4") never appear in these sentences.
 */
import { auditAction, describeKey } from "@/features/admin/settings/catalog";

export type Group = "shop" | "rider" | "order" | "area" | "area-paused" | "money" | "setting" | "security" | "talk" | "other";

const PREFIX: [string, Group][] = [
  ["area.paused", "area-paused"],
  ["shop.", "shop"],
  ["product.", "shop"],
  ["rider.", "rider"],
  ["order.", "order"],
  ["orders.", "order"],
  ["area.", "area"],
  ["bill.", "money"],
  ["cash.", "money"],
  ["payment.", "money"],
  ["setting.", "setting"],
  ["admin.", "security"],
  ["account.", "security"],
  ["number.", "security"],
  ["complaint.", "talk"],
  ["chat.", "talk"],
  ["review.", "talk"],
];

export function groupOf(what: string): Group {
  return PREFIX.find(([prefix]) => what.startsWith(prefix))?.[1] ?? "other";
}

/** The keys that differ between before and after, for the drawer. */
export function changedKeys(before: unknown, after: unknown): { key: string; before: unknown; after: unknown }[] {
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
  if (!isObject(before) || !isObject(after)) return [{ key: "value", before, after }];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }));
}

/** UI7-3/UI7-4: the kinds of action, shared with the dashboard's activity filter. */
export const KINDS: { value: string; label: string; groups: string[] }[] = [
  { value: "all", label: "Everything", groups: [] },
  { value: "order", label: "Orders", groups: ["order"] },
  { value: "shop", label: "Shops", groups: ["shop"] },
  { value: "rider", label: "Riders", groups: ["rider"] },
  { value: "money", label: "Money", groups: ["money"] },
  { value: "area", label: "Areas", groups: ["area", "area-paused"] },
  { value: "security", label: "Security & settings", groups: ["security", "setting"] },
  { value: "talk", label: "Complaints, chats & reviews", groups: ["talk"] },
];

export function ofKind(what: string, kind: string): boolean {
  const groups = KINDS.find((k) => k.value === kind)?.groups ?? [];
  return groups.length === 0 || groups.includes(groupOf(what));
}


/** What happened, from the actor's side. Unknown actions fall back to their words. */
const PHRASES: Record<string, string> = {
  "shop.approved": "Approved a shop",
  "orders.exported": "Exported orders",
  "shop.checked_in": "Shop checked in",
  "rider.approved": "Approved a rider",
  "rider.status_changed": "Changed a rider's status",
  "rider.signed_up": "New rider signed up",
  "rider.online": "Rider went online",
  "rider.offline": "Rider went offline",
  "account.created": "New account signed up",
  "account.deleted": "Deleted an account",
  "account.signed_in": "Signed in",
  "account.made_admin": "Made an admin",
  "account.role_changed": "Changed an account's role",
  "account.mobile_changed": "Changed a mobile number",
  "admin.signed_in": "Admin signed in",
  "area.created": "Created an area",
  "area.updated": "Updated an area",
  "area.paused": "Paused an area",
  "area.deleted": "Deleted an area",
  "bill.created": "Issued a bill",
  "bill.paid": "Bill paid",
  "bill.payment_recorded": "Recorded a bill payment",
  "cash.recorded": "Recorded cash",
  "complaint.created": "New complaint",
  "complaint.resolved": "Resolved a complaint",
  "order.placed": "New order",
  "order.refunded": "Refunded an order",
  "order.rider_assigned": "Assigned a rider",
  "review.hidden": "Hid a review",
  "review.replied": "Replied to a review",
  "number.blocked": "Blocked a number",
  "number.unblocked": "Unblocked a number",
};

/** UI31-1: action codes whose plain words contain the search (sent to the server). */
export function codesMatching(q: string): string[] {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  return Object.entries(PHRASES)
    .filter(([code, words]) => words.toLowerCase().includes(needle) || code.includes(needle))
    .map(([code]) => code)
    .slice(0, 50);
}

export type Wordable = { what: string; target_id: string; target_label?: string | null };

export function phrase(row: Wordable): string {
  if (row.what === "setting.value") return `Changed “${describeKey(row.target_id).label}”`;
  const words = PHRASES[row.what] ?? auditAction(row.what);
  return row.target_label ? `${words}: ${row.target_label}` : words;
}

/* UI23-3: only the changes, in plain words. */

/** Fields an admin never needs to read: ids and bookkeeping. */
const INTERNAL = /^(id|pk|.+_id|.+_ids|updated_at|created_at|modified_at|version|idempotency_key|request_fingerprint)$/;
/** Fields whose values must never print (only that they changed). */
const SECRET = /(password|token|secret|hash|totp|recovery|otp|pin)/i;
const MONEY = /(fee|fees|total|amount|price|subscription|bill|change|discount|income|balance|paid|owed|cash_on_hand)$/;

const LABELS: Record<string, string> = {
  is_active: "Active",
  active: "Active",
  radius_km: "Radius (km)",
  mobile: "Mobile number",
  name: "Name",
  status: "Status",
  role: "Role",
  hidden: "Hidden",
  hidden_reason: "Why hidden",
  paused: "Paused",
  opens_at: "Opens at",
  closes_at: "Closes at",
  cash_on_hand: "Cash on hand",
  delivery_fee: "Delivery fee",
  service_fee: "Service fee",
  due_date: "Due date",
  receipt_number: "Receipt number",
};

/** "radius_km" → "Radius (km)", "is_active" → "Active", "shop_reply" → "Shop reply". */
export function fieldLabel(key: string): string {
  if (LABELS[key]) return LABELS[key];
  const words = key
    .replace(/^is_/, "")
    .replace(/_(km|m|min|kg)$/, " ($1)")
    .replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const sentence = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** A value as a person reads it. */
export function humanValue(key: string, value: unknown): string {
  if (value === undefined || value === null || value === "") return "empty";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    if (value.length === 0) return "none";
    return value.length <= 3 && value.every((v) => typeof v !== "object") ? value.map((v) => humanValue(key, v)).join(", ") : `${value.length} items`;
  }
  if (typeof value === "object") {
    const n = Object.keys(value as object).length;
    return `${n} ${n === 1 ? "detail" : "details"}`;
  }
  const text = String(value);
  if (MONEY.test(key) && /^-?\d+(\.\d+)?$/.test(text)) {
    return `₱${Number(text).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(text) && !Number.isNaN(Date.parse(text))) {
    return new Date(text).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return new Date(`${text}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
  }
  if (/^[a-z]+(_[a-z]+)*$/.test(text)) return sentence(text.replaceAll("_", " "));
  return text;
}

export type Change = { key: string; label: string; before: string; after: string };

/** What changed, labelled and formatted; bookkeeping left out, secrets masked. */
export function visibleChanges(before: unknown, after: unknown): Change[] {
  // A record made or removed: compare its fields against nothing.
  const isObject = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);
  const empty = (v: unknown) => v === null || v === undefined;
  if (empty(before) && isObject(after)) before = {};
  if (empty(after) && isObject(before)) after = {};
  return changedKeys(before, after)
    .filter((row) => !INTERNAL.test(row.key))
    .map((row) =>
      SECRET.test(row.key)
        ? { key: row.key, label: fieldLabel(row.key), before: "hidden", after: "changed" }
        : { key: row.key, label: fieldLabel(row.key), before: humanValue(row.key, row.before), after: humanValue(row.key, row.after) },
    );
}

/** One line for the table: "Status: Open → Paused" (+ "and 2 more"). */
export function changeLine(before: unknown, after: unknown): string {
  if ((before === null || before === undefined) && (after === null || after === undefined)) return "";
  const rows = visibleChanges(before, after);
  if (rows.length === 0) return "";
  const first = rows[0];
  const text = first.before === "empty" && first.key !== "value" ? `${first.label}: ${first.after}` : `${first.label}: ${first.before} → ${first.after}`;
  return rows.length > 1 ? `${text}, and ${rows.length - 1} more` : text;
}

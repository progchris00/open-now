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

export type Wordable = { what: string; target_id: string; target_label?: string | null };

export function phrase(row: Wordable): string {
  if (row.what === "setting.value") return `Changed “${describeKey(row.target_id).label}”`;
  const words = PHRASES[row.what] ?? auditAction(row.what);
  return row.target_label ? `${words}: ${row.target_label}` : words;
}

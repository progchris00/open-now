/**
 * UI27: what the bell and the Notifications page share. "Needs you" rows are
 * specific (shops and riders apart), each linking to its exact list; "last
 * seen" is per browser (localStorage) and drives the New tags.
 */
export type CountKey = "shops_pending" | "riders_pending" | "needs_rider" | "complaints" | "payments" | "bills_overdue";

export const NEEDS: { key: CountKey; href: string; one: string; many: string }[] = [
  { key: "shops_pending", href: "/admin/approvals?tab=shops", one: "shop waiting for approval", many: "shops waiting for approval" },
  { key: "riders_pending", href: "/admin/approvals?tab=riders", one: "rider waiting for approval", many: "riders waiting for approval" },
  { key: "needs_rider", href: "/admin/orders?view=needs_rider", one: "order needs a rider", many: "orders need a rider" },
  { key: "complaints", href: "/admin/complaints", one: "open complaint", many: "open complaints" },
  { key: "payments", href: "/admin/money?tab=payments", one: "online payment to check", many: "online payments to check" },
  { key: "bills_overdue", href: "/admin/bills?bills=overdue", one: "overdue bill", many: "overdue bills" },
];

export const SEEN_KEY = "openow-admin-notif-seen";

/** When this browser last looked (Infinity: nothing is New). */
export function readSeen(): number {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? Date.parse(raw) || Infinity : Infinity;
  } catch {
    return Infinity;
  }
}

/** Saves "now" as the last look; false when the browser has no storage. */
export function markSeen(): boolean {
  try {
    localStorage.setItem(SEEN_KEY, new Date().toISOString());
    return true;
  } catch {
    return false;
  }
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

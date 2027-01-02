/**
 * UI4-2: the admin console's pages and its waiting queues. The URLs are the
 * same as before. UI42-1: five groups, Now, People, Money, Trust and Setup.
 */
import {
  Bell,
  Bike,
  CalendarCheck,
  ChartColumn,
  ClipboardList,
  History,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  MessagesSquare,
  ReceiptText,
  Settings,
  ShieldCheck,
  Star,
  Store,
  UserCheck,
  UserRound,
  UsersRound,
  Wallet,
} from "lucide-react";

import type { AdminCounts } from "@/api/admin";

export type AdminPage = {
  label: string;
  href: string;
  group: string;
  icon: typeof LayoutDashboard;
  /** The g-then-key shortcut. */
  key?: string;
  /** UI7-1: false = reached from the profile menu and search, not the rail. */
  rail?: boolean;
  /** UI43-7: shown as a tab inside this page's family (Security or Settings), not in the sidebar. */
  parent?: string;
};

export const PAGES: AdminPage[] = [
  { label: "Dashboard", href: "/admin", group: "Now", icon: LayoutDashboard, key: "d" },
  { label: "Orders", href: "/admin/orders", group: "Now", icon: ClipboardList, key: "o" },
  { label: "Messages", href: "/admin/messages", group: "Now", icon: MessagesSquare, rail: false },
  { label: "Notifications", href: "/admin/notifications", group: "Now", icon: Bell, rail: false },
  { label: "Today's shops", href: "/admin/shops-today", group: "Now", icon: CalendarCheck, key: "t" },
  { label: "Shops", href: "/admin/shops", group: "People", icon: Store },
  { label: "Riders", href: "/admin/riders", group: "People", icon: Bike },
  { label: "Approvals", href: "/admin/approvals", group: "People", icon: UserCheck, key: "a" },
  { label: "Cash & payments", href: "/admin/money", group: "Money", icon: Wallet, key: "m" },
  { label: "Monthly bills", href: "/admin/bills", group: "Money", icon: ReceiptText, key: "b" },
  { label: "Complaints", href: "/admin/complaints", group: "Trust", icon: MessageSquareWarning, key: "c" },
  { label: "Reviews", href: "/admin/reviews", group: "Trust", icon: Star },
  { label: "Areas", href: "/admin/areas", group: "Setup", icon: MapPin },
  { label: "Reports", href: "/admin/reports", group: "Setup", icon: ChartColumn, key: "r" },
  { label: "Audit log", href: "/admin/audit", group: "Setup", icon: History, parent: "/admin/security" },
  { label: "Settings", href: "/admin/settings", group: "Setup", icon: Settings, key: "s" },
  { label: "Admin team", href: "/admin/team", group: "Setup", icon: UsersRound, parent: "/admin/security" },
  { label: "Security", href: "/admin/security", group: "Setup", icon: ShieldCheck },
  { label: "Places to fix", href: "/admin/places", group: "Setup", icon: MapPin, parent: "/admin/settings" },
  { label: "Profile", href: "/admin/profile", group: "Setup", icon: UserRound, rail: false },
];

/**
 * UI43-1 The five hubs of the control bar. A hub opens its first page; its
 * pages are the tabs under the bar. Pages with rail: false (Profile, Messages,
 * Notifications) live in the bar's menus instead.
 */
export type Hub = { label: string; href: string; icon: typeof LayoutDashboard };

export const HUBS: Hub[] = [
  { label: "Now", href: "/admin", icon: LayoutDashboard },
  { label: "People", href: "/admin/shops", icon: UsersRound },
  { label: "Money", href: "/admin/money", icon: Wallet },
  { label: "Trust", href: "/admin/complaints", icon: MessageSquareWarning },
  { label: "Setup", href: "/admin/areas", icon: Settings },
];

export function hubPages(hub: string): AdminPage[] {
  return PAGES.filter((page) => page.group === hub && page.rail !== false && !page.parent);
}

/** UI43-7: a page's family (itself first, then the pages it holds as tabs), or null. */
export const FAMILIES: { href: string; label: string; first: string; members: string[] }[] = [
  { href: "/admin/security", label: "Security pages", first: "Your security", members: ["/admin/team", "/admin/audit"] },
  { href: "/admin/settings", label: "Settings pages", first: "Settings", members: ["/admin/places"] },
];

export function familyOf(pathname: string) {
  return (
    FAMILIES.find((f) => [f.href, ...f.members].some((href) => pathname === href || pathname.startsWith(`${href}/`))) ?? null
  );
}

/** The sidebar link that is lit for this path: a tab page lights its family's page. */
export function isLit(page: AdminPage, pathname: string): boolean {
  if (isCurrentPage(page, pathname)) return true;
  return PAGES.some((child) => child.parent === page.href && isCurrentPage(child, pathname));
}

/** The hub a path belongs to (a detail page counts as its list's hub); null for profile and inboxes. */
export function hubOf(pathname: string): Hub | null {
  const page = PAGES.filter((p) => p.rail !== false && isCurrentPage(p, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  return page ? (HUBS.find((hub) => hub.label === page.group) ?? null) : null;
}

export function isCurrentPage(page: AdminPage, pathname: string): boolean {
  if (page.href === "/admin") return pathname === "/admin";
  return pathname === page.href || pathname.startsWith(`${page.href}/`);
}

export type Queue = {
  key: Exclude<keyof AdminCounts, "mine">;
  label: string;
  href: string;
  /** How soon a person must act: a waiting order is worse than a bill. */
  weight: number;
};

export const QUEUES: Queue[] = [
  { key: "needs_rider", label: "Orders without a rider", href: "/admin/orders?tab=needs-rider", weight: 5 },
  { key: "complaints", label: "Open complaints", href: "/admin/complaints", weight: 4 },
  { key: "payments", label: "Payments to check", href: "/admin/money", weight: 3 },
  { key: "approvals", label: "Approvals", href: "/admin/approvals", weight: 2 },
  { key: "bills_overdue", label: "Overdue bills", href: "/admin/bills", weight: 1 },
];

/** A bar reaches full length at this many; the number stays exact. */
export const BAR_CAP = 10;

export type WaitingLine = Queue & { count: number; share: number };

/** Queues with work, most urgent first (weight × count, then weight). */
/** UI27: only the queue counts matter here (shops/riders apart are optional). */
export function waitingLines(counts: Partial<AdminCounts>): WaitingLine[] {
  // UI36-6: only the queues this role acts on; Viewer (none) still sees them all, read-only.
  const mine = counts.mine?.length ? new Set(counts.mine) : null;
  return QUEUES.filter((queue) => !mine || mine.has(queue.key)).map((queue) => ({
    ...queue,
    count: counts[queue.key] ?? 0,
    share: Math.min(counts[queue.key] ?? 0, BAR_CAP) / BAR_CAP,
  }))
    .filter((line) => line.count > 0)
    .sort((a, b) => b.count * b.weight - a.count * a.weight || b.weight - a.weight);
}

/** UI7-1: the rail's groups, in order, with the pages shown in each. */
export function railGroups(): { group: string; pages: AdminPage[] }[] {
  const shown = PAGES.filter((page) => page.rail !== false);
  return [...new Set(shown.map((page) => page.group))].map((group) => ({
    group,
    pages: shown.filter((page) => page.group === group),
  }));
}

/** UI43-1: how much waits on each page (by the queue's page), only pages with work. */
export function waitingByPage(counts: Partial<AdminCounts> | undefined): Record<string, number> {
  const totals: Record<string, number> = {};
  if (!counts) return totals;
  for (const queue of QUEUES) {
    const count = counts[queue.key] ?? 0;
    if (count <= 0) continue;
    const path = queue.href.split("?")[0];
    totals[path] = (totals[path] ?? 0) + count;
  }
  return totals;
}

/** UI43-1: how much waits in each hub; hubs with nothing are left out. */
export function waitingByHub(counts: Partial<AdminCounts> | undefined): Record<string, number> {
  return Object.fromEntries(Object.entries(waitingByGroup(counts)).filter(([, count]) => count > 0));
}

/** UI7-1: how much is waiting behind each rail group (by the queue's page). */
export function waitingByGroup(counts: Partial<AdminCounts> | undefined): Record<string, number> {
  const totals: Record<string, number> = {};
  if (!counts) return totals;
  for (const queue of QUEUES) {
    const path = queue.href.split("?")[0];
    const page = PAGES.find((candidate) => candidate.href === path);
    if (page) totals[page.group] = (totals[page.group] ?? 0) + (counts[queue.key] ?? 0);
  }
  return totals;
}

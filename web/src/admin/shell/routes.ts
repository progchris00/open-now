/**
 * UI4-2: the admin console's pages and its waiting queues. The URLs are the
 * same as before; only the grouping and names are the console's own.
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
};

export const PAGES: AdminPage[] = [
  { label: "Dashboard", href: "/admin", group: "Today", icon: LayoutDashboard, key: "d" },
  { label: "Orders", href: "/admin/orders", group: "Today", icon: ClipboardList, key: "o" },
  { label: "Messages", href: "/admin/messages", group: "Today", icon: MessagesSquare, rail: false },
  { label: "Notifications", href: "/admin/notifications", group: "Today", icon: Bell, rail: false },
  { label: "Today's shops", href: "/admin/shops-today", group: "Today", icon: CalendarCheck, key: "t" },
  { label: "Shops", href: "/admin/shops", group: "People and places", icon: Store },
  { label: "Riders", href: "/admin/riders", group: "People and places", icon: Bike },
  { label: "Approvals", href: "/admin/approvals", group: "People and places", icon: UserCheck, key: "a" },
  { label: "Areas", href: "/admin/areas", group: "People and places", icon: MapPin },
  { label: "Cash & payments", href: "/admin/money", group: "Money", icon: Wallet, key: "m" },
  { label: "Monthly bills", href: "/admin/bills", group: "Money", icon: ReceiptText, key: "b" },
  { label: "Complaints", href: "/admin/complaints", group: "Trust", icon: MessageSquareWarning, key: "c" },
  { label: "Reviews", href: "/admin/reviews", group: "Trust", icon: Star },
  { label: "Reports", href: "/admin/reports", group: "System", icon: ChartColumn, key: "r" },
  { label: "Audit log", href: "/admin/audit", group: "System", icon: History },
  { label: "Places to fix", href: "/admin/places", group: "System", icon: MapPin, rail: false },
  { label: "Settings", href: "/admin/settings", group: "System", icon: Settings, key: "s", rail: false },
  { label: "Security", href: "/admin/security", group: "System", icon: ShieldCheck, rail: false },
  { label: "Admin team", href: "/admin/team", group: "System", icon: UsersRound, rail: false },
  { label: "Profile", href: "/admin/profile", group: "System", icon: UserRound, rail: false },
];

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

/** UI7-1: how much is waiting behind each rail group (by the queue's page). */
export function waitingByGroup(counts: AdminCounts | undefined): Record<string, number> {
  const totals: Record<string, number> = {};
  if (!counts) return totals;
  for (const queue of QUEUES) {
    const path = queue.href.split("?")[0];
    const page = PAGES.find((candidate) => candidate.href === path);
    if (page) totals[page.group] = (totals[page.group] ?? 0) + (counts[queue.key] ?? 0);
  }
  return totals;
}

/**
 * UI4-2: the admin console's pages and its waiting queues. The URLs are the
 * same as before; only the grouping and names are the console's own.
 */
import {
  CalendarCheck,
  ChartColumn,
  ClipboardList,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  ReceiptText,
  Settings,
  ShieldCheck,
  Star,
  UserCheck,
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
};

export const PAGES: AdminPage[] = [
  { label: "Dashboard", href: "/admin", group: "Today", icon: LayoutDashboard, key: "d" },
  { label: "Orders", href: "/admin/orders", group: "Today", icon: ClipboardList, key: "o" },
  { label: "Today's shops", href: "/admin/shops-today", group: "Today", icon: CalendarCheck, key: "t" },
  { label: "Approvals", href: "/admin/approvals", group: "People and places", icon: UserCheck, key: "a" },
  { label: "Areas", href: "/admin/areas", group: "People and places", icon: MapPin },
  { label: "Cash & payments", href: "/admin/money", group: "Money", icon: Wallet, key: "m" },
  { label: "Monthly bills", href: "/admin/bills", group: "Money", icon: ReceiptText, key: "b" },
  { label: "Complaints", href: "/admin/complaints", group: "Trust", icon: MessageSquareWarning, key: "c" },
  { label: "Reviews", href: "/admin/reviews", group: "Trust", icon: Star },
  { label: "Reports", href: "/admin/reports", group: "System", icon: ChartColumn, key: "r" },
  { label: "Settings", href: "/admin/settings", group: "System", icon: Settings, key: "s" },
  { label: "Security", href: "/admin/security", group: "System", icon: ShieldCheck },
];

export function isCurrentPage(page: AdminPage, pathname: string): boolean {
  if (page.href === "/admin") return pathname === "/admin";
  return pathname === page.href || pathname.startsWith(`${page.href}/`);
}

export type Queue = {
  key: keyof AdminCounts;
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
export function waitingLines(counts: AdminCounts): WaitingLine[] {
  return QUEUES.map((queue) => ({
    ...queue,
    count: counts[queue.key] ?? 0,
    share: Math.min(counts[queue.key] ?? 0, BAR_CAP) / BAR_CAP,
  }))
    .filter((line) => line.count > 0)
    .sort((a, b) => b.count * b.weight - a.count * a.weight || b.weight - a.weight);
}

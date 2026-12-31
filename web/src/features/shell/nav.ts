/**
 * Navigation for each role (S1-06.2), in the order the sample layout shows.
 * Paths are the routes each story adds; a link to a page that is not built
 * yet shows the app's not-found page.
 */
import type { LucideIcon } from "lucide-react";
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

export type Role = "customer" | "merchant" | "rider" | "admin";

export type NavItem = {
  label: string;
  href: string;
  /** Other paths that count as this item for aria-current. */
  match?: string[];
  /** UI2: the admin sidebar groups items by job. */
  group?: string;
  /** UI2: a waiting count from /api/admin/counts shown as a badge. */
  badge?: "approvals" | "needs_rider" | "complaints" | "payments" | "bills_overdue";
  /** UI3-2: the icon in the admin sidebar, phone bar and command menu. */
  icon?: LucideIcon;
  /** UI3-2: a short label for the admin phone bar; only these items are on it. */
  phone?: string;
};

export const NAV: Record<Role, NavItem[]> = {
  customer: [
    { label: "Home", href: "/", match: ["/shops", "/cart", "/checkout"] },
    { label: "Orders", href: "/orders" },
    { label: "Account", href: "/account", match: ["/sign-in"] },
  ],
  merchant: [
    { label: "Orders", href: "/merchant/orders" },
    { label: "Chat", href: "/merchant/chat", match: ["/merchant/inquiries"] },
    { label: "Balik Suki", href: "/merchant/balik-suki" },
    { label: "Profile", href: "/merchant/profile" },
    { label: "Check-in", href: "/merchant/check-in" },
    { label: "Products", href: "/merchant/products" },
    { label: "Store hours", href: "/merchant/hours" },
    { label: "Monthly bill", href: "/merchant/bill" },
    { label: "Records", href: "/merchant/records" },
    { label: "Settings", href: "/merchant/settings" },
  ],
  // UI41: four places, named by what the rider wants. Ride also covers the
  // old Tasks page; Wallet and Me the old Earnings and Account addresses.
  rider: [
    // UI73: Wallet second, Orders in the middle, Messages fourth. UI77: Messages is the inbox.
    { label: "Ride", href: "/rider", match: ["/rider/tasks"] },
    { label: "Wallet", href: "/rider/wallet", match: ["/rider/earnings"] },
    { label: "Orders", href: "/rider/orders" },
    { label: "Messages", href: "/rider/messages", match: ["/rider/support/chat"] },
    { label: "Me", href: "/rider/me", match: ["/rider/account"] },
  ],
  admin: [
    { label: "Dashboard", href: "/admin", group: "Today", icon: LayoutDashboard, phone: "Dashboard" },
    { label: "Orders", href: "/admin/orders", group: "Today", badge: "needs_rider", icon: ClipboardList, phone: "Orders" },
    { label: "Today's shops", href: "/admin/shops-today", group: "Today", icon: CalendarCheck },
    { label: "Approvals", href: "/admin/approvals", group: "People", badge: "approvals", icon: UserCheck, phone: "Approvals" },
    { label: "Cash & payments", href: "/admin/money", group: "Money", badge: "payments", icon: Wallet, phone: "Money" },
    { label: "Monthly bills", href: "/admin/bills", group: "Money", badge: "bills_overdue", icon: ReceiptText },
    { label: "Areas", href: "/admin/areas", group: "Places", icon: MapPin },
    { label: "Complaints", href: "/admin/complaints", group: "Trust", badge: "complaints", icon: MessageSquareWarning },
    { label: "Reviews", href: "/admin/reviews", group: "Trust", icon: Star },
    { label: "Reports", href: "/admin/reports", group: "System", icon: ChartColumn },
    { label: "Settings", href: "/admin/settings", group: "System", icon: Settings },
    { label: "Security", href: "/admin/security", group: "System", icon: ShieldCheck },
  ],
};

/** A role's home (/, /rider, /admin) is a prefix of every other item. */
function isHome(item: NavItem, role: Role): boolean {
  return NAV[role].every((other) => other.href.startsWith(item.href));
}

function within(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function isCurrent(item: NavItem, pathname: string, role: Role): boolean {
  if (item.href === pathname) return true;
  if ((item.match ?? []).some((path) => within(pathname, path))) return true;
  return !isHome(item, role) && within(pathname, item.href);
}

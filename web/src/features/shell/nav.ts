/**
 * Navigation for each role (S1-06.2), in the order the sample layout shows.
 * Paths are the routes each story adds; a link to a page that is not built
 * yet shows the app's not-found page.
 */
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
  rider: [
    { label: "Home", href: "/rider" },
    { label: "Tasks", href: "/rider/tasks" },
    { label: "Earnings", href: "/rider/earnings" },
    { label: "Account", href: "/rider/account" },
  ],
  admin: [
    { label: "Dashboard", href: "/admin", group: "Today" },
    { label: "Orders", href: "/admin/orders", group: "Today", badge: "needs_rider" },
    { label: "Today's shops", href: "/admin/shops-today", group: "Today" },
    { label: "Approvals", href: "/admin/approvals", group: "People", badge: "approvals" },
    { label: "Cash & payments", href: "/admin/money", group: "Money", badge: "payments" },
    { label: "Monthly bills", href: "/admin/bills", group: "Money", badge: "bills_overdue" },
    { label: "Areas", href: "/admin/areas", group: "Places" },
    { label: "Complaints", href: "/admin/complaints", group: "Trust", badge: "complaints" },
    { label: "Reviews", href: "/admin/reviews", group: "Trust" },
    { label: "Reports", href: "/admin/reports", group: "System" },
    { label: "Settings", href: "/admin/settings", group: "System" },
    { label: "Security", href: "/admin/security", group: "System" },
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

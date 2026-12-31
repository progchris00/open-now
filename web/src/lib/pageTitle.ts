/**
 * UI75: every browser tab reads "Openow | <Page>" ("Openow Admin | <Page>" in the console).
 * Names are generic on purpose: no names, phone numbers or order IDs in a tab.
 */
const PAGES: Record<string, string> = {
  "/": "Home",
  "/shops": "Shop",
  "/cart": "Cart",
  "/checkout": "Checkout",
  "/orders": "Orders",
  "/orders/*": "Order status",
  "/account": "Account",
  "/notifications": "Notifications",
  "/not-my-order": "Not my order",
  "/privacy": "Privacy",
  "/sign-in": "Sign in",
  "/join": "Join Openow",
  "/join/rider": "Become a rider",
  "/status": "Status",
  "/delivery-details": "Delivery details",

  "/rider": "Ride",
  "/rider/tasks": "Ride",
  "/rider/wallet": "Wallet",
  "/rider/earnings": "Wallet",
  "/rider/orders": "Orders",
  "/rider/orders/*": "Order",
  "/rider/support": "Customer service",
  "/rider/support/chat": "Customer service",
  "/rider/messages": "Messages",
  "/rider/messages/*": "Chat",
  "/rider/me": "Me",
  "/rider/account": "Me",
  "/rider/notifications": "Notifications",
  "/rider/sign-up": "Rider sign-up",

  "/merchant": "Today",
  "/merchant/orders": "Orders",
  "/merchant/chat": "Chat",
  "/merchant/inquiries": "Chat",
  "/merchant/balik-suki": "Balik Suki",
  "/merchant/profile": "Profile",
  "/merchant/check-in": "Check-in",
  "/merchant/products": "Products",
  "/merchant/hours": "Store hours",
  "/merchant/bill": "Monthly bill",
  "/merchant/records": "Records",
  "/merchant/settings": "Settings",
  "/merchant/support": "Customer service",

  "/admin": "Dashboard",
  "/admin/login": "Sign in",
  "/admin/setup": "Set up",
  "/admin/orders": "Orders",
  "/admin/messages": "Messages",
  "/admin/notifications": "Notifications",
  "/admin/shops-today": "Today's shops",
  "/admin/shops": "Shops",
  "/admin/shops/*": "Shop",
  "/admin/riders": "Riders",
  "/admin/riders/*": "Rider",
  "/admin/approvals": "Approvals",
  "/admin/money": "Cash & payments",
  "/admin/bills": "Monthly bills",
  "/admin/complaints": "Complaints",
  "/admin/reviews": "Reviews",
  "/admin/areas": "Areas",
  "/admin/areas/regions": "Regions",
  "/admin/areas/regions/*": "Region",
  "/admin/reports": "Reports",
  "/admin/audit": "Audit log",
  "/admin/settings": "Settings",
  "/admin/team": "Admin team",
  "/admin/security": "Security",
  "/admin/places": "Places to fix",
  "/admin/profile": "Profile",
};

function lookup(path: string): string | undefined {
  if (PAGES[path]) return PAGES[path];
  const parts = path.split("/");
  // "/orders/55" → "/orders/*"; then fall back to the parent page ("/shops/12" → "/shops").
  for (let i = parts.length - 1; i > 1; i--) {
    const wild = [...parts.slice(0, i), "*"].join("/");
    if (PAGES[wild]) return PAGES[wild];
    const parent = parts.slice(0, i).join("/");
    if (PAGES[parent]) return PAGES[parent];
  }
  return undefined;
}

export function pageTitle(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const name = lookup(path);
  const brand = path === "/admin" || path.startsWith("/admin/") ? "Openow Admin" : "Openow";
  return name ? `${brand} | ${name}` : "Openow";
}

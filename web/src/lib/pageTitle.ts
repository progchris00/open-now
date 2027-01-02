/**
 * UI75: every browser tab reads "Openow | <Page>" ("Openow Admin | <Page>" in the console).
 * Names are generic on purpose: no names, phone numbers or order IDs in a tab.
 */
import { msg } from "@/i18n/core";

const PAGES: Record<string, string> = {
  "/": msg("Home"),
  "/shops": msg("Shop"),
  "/cart": msg("Cart"),
  "/checkout": msg("Checkout"),
  "/orders": msg("Orders"),
  "/orders/*": msg("Order status"),
  "/account": msg("Account"),
  "/notifications": msg("Notifications"),
  "/not-my-order": msg("Not my order"),
  "/privacy": msg("Privacy"),
  "/about": msg("About Openow"),
  "/help": msg("Help centre"),
  "/contact": msg("Contact us"),
  "/terms": msg("Terms of service"),
  "/sign-in": msg("Sign in"),
  "/join": msg("Join Openow"),
  "/join/rider": msg("Become a rider"),
  "/status": msg("Status"),
  "/delivery-details": msg("Delivery details"),

  "/rider": msg("Ride"),
  "/rider/tasks": msg("Ride"),
  "/rider/wallet": msg("Wallet"),
  "/rider/earnings": msg("Wallet"),
  "/rider/orders": msg("Orders"),
  "/rider/orders/*": msg("Order"),
  "/rider/support": msg("Customer service"),
  "/rider/support/chat": msg("Customer service"),
  "/rider/messages": msg("Messages"),
  "/rider/messages/*": msg("Chat"),
  "/rider/me": msg("Me"),
  "/rider/account": msg("Me"),
  "/rider/notifications": msg("Notifications"),
  "/rider/sign-up": msg("Rider sign-up"),

  "/merchant": msg("Today"),
  "/merchant/orders": msg("Orders"),
  "/merchant/chat": msg("Chat"),
  "/merchant/inquiries": msg("Chat"),
  "/merchant/balik-suki": "Balik Suki",
  "/merchant/profile": msg("Profile"),
  "/merchant/check-in": msg("Check-in"),
  "/merchant/products": msg("Products"),
  "/merchant/hours": msg("Store hours"),
  "/merchant/bill": msg("Monthly bill"),
  "/merchant/records": msg("Records"),
  "/merchant/settings": msg("Settings"),
  "/merchant/support": msg("Customer service"),

  "/admin": msg("Dashboard"),
  "/admin/login": msg("Sign in"),
  "/admin/setup": msg("Set up"),
  "/admin/orders": msg("Orders"),
  "/admin/messages": msg("Messages"),
  "/admin/notifications": msg("Notifications"),
  "/admin/shops-today": msg("Today's shops"),
  "/admin/shops": msg("Shops"),
  "/admin/shops/*": msg("Shop"),
  "/admin/riders": msg("Riders"),
  "/admin/riders/*": msg("Rider"),
  "/admin/approvals": msg("Approvals"),
  "/admin/money": msg("Cash & payments"),
  "/admin/bills": msg("Monthly bills"),
  "/admin/complaints": msg("Complaints"),
  "/admin/reviews": msg("Reviews"),
  "/admin/areas": msg("Areas"),
  "/admin/areas/regions": msg("Regions"),
  "/admin/areas/regions/*": msg("Region"),
  "/admin/reports": msg("Reports"),
  "/admin/audit": msg("Audit log"),
  "/admin/settings": msg("Settings"),
  "/admin/team": msg("Admin team"),
  "/admin/security": msg("Security"),
  "/admin/places": msg("Places to fix"),
  "/admin/profile": msg("Profile"),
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

/** I18N-2: `t` translates the page name (the brand stays). */
export function pageTitle(pathname: string, t: (text: string) => string = (text) => text): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const name = lookup(path);
  const brand = path === "/admin" || path.startsWith("/admin/") ? "Openow Admin" : "Openow";
  return name ? `${brand} | ${t(name)}` : "Openow";
}

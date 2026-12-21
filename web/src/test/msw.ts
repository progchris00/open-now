/**
 * A fake API for component tests (MSW). Tests add handlers with
 * `server.use(...)`; any request without a handler fails the test.
 */
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { PLACES } from "./places";

/** The origin jsdom gives the page, which the API client calls. */
export const API = "http://localhost:3000";

// UI13-2: the signed-in shell always asks for rows per page; tests that care override it.
export const server = setupServer(
  // UI15-3: Philippine places for the address pickers (a small fake list).
  http.get(`${API}/api/places/provinces`, () => HttpResponse.json(PLACES.provinces)),
  http.get(`${API}/api/places/cities`, ({ request }) =>
    HttpResponse.json(PLACES.cities[new URL(request.url).searchParams.get("province") ?? ""] ?? []),
  ),
  http.get(`${API}/api/places/barangays`, ({ request }) =>
    HttpResponse.json(PLACES.barangays[new URL(request.url).searchParams.get("city") ?? ""] ?? []),
  ),
  // UI42-3: Approvals lists who approved what; tests that care override it.
  http.get(`${API}/api/admin/audit`, () => HttpResponse.json([])),
  http.get(`${API}/api/admin/preferences/tables`, () =>
    HttpResponse.json({ default: 10, sizes: [10, 25, 50, 100], tables: {} }),
  ),
  // UI15-4: Today's shops cards, columns and filters (defaults).
  http.get(`${API}/api/admin/preferences/shops-today`, () =>
    HttpResponse.json({
      cards: ["open_today", "open_now", "closed_today", "no_answer", "all"],
      columns: ["shop", "checkin", "hours", "checked_in_at", "now", "reach"].map((key) => ({ key })),
      filters: ["location", "search"],
    }),
  ),
  // UI15-6: a shop's page figures and periods (defaults).
  http.get(`${API}/api/admin/preferences/shop-page`, () =>
    HttpResponse.json({ figures: ["sales", "orders", "avg_order_value", "acceptance_rate"], periods: ["yesterday", "week", "month"] }),
  ),
  // UI15-7: a rider's page figures and periods (defaults).
  http.get(`${API}/api/admin/preferences/rider-page`, () =>
    HttpResponse.json({ figures: ["deliveries", "earnings", "avg_fee", "offer_acceptance"], periods: ["yesterday", "week", "month"] }),
  ),
  // UI18-2: shop and rider support badge.
  http.get(`${API}/api/support-chat/unread`, () => HttpResponse.json({ unread: 0 })),
  // UI17: the top-bar Messages icon (no conversations by default).
  http.get(`${API}/api/admin/inbox/threads`, () => HttpResponse.json([])),
  // UI16-6: places to fix (none by default).
  http.get(`${API}/api/admin/places/unmatched`, () => HttpResponse.json([])),
  // UI16-3: map pins (none by default).
  http.get(`${API}/api/admin/areas/pins`, () => HttpResponse.json({ shops: [], riders: [] })),
  // UI15-8: area figures (none by default).
  http.get(`${API}/api/admin/areas/stats`, () => HttpResponse.json([])),
  // UI14-4: the audit log and the search load the settings list for its labels.
  http.get(`${API}/api/admin/settings`, () => HttpResponse.json([])),
  // UI14-3: Settings lists the platform groups.
  http.get(`${API}/api/admin/settings/groups`, () =>
    HttpResponse.json([
      { id: "orders", label: "Orders", summary: "Timers and limits from checkout to acceptance.", icon: "shopping-bag" },
      { id: "delivery", label: "Delivery & riders", summary: "Fees, offers, failed deliveries and rider tools.", icon: "bike" },
      { id: "money", label: "Payments & fees", summary: "Cash limits, online payment and what shops pay.", icon: "receipt" },
      { id: "customers", label: "Customers & rewards", summary: "Tiers, strikes and Balik Suki points.", icon: "users" },
      { id: "shops", label: "Shops", summary: "Check-in, documents, photos, reviews and areas.", icon: "store" },
      { id: "signin", label: "Sign-in & messages", summary: "Sign-in codes, sessions, SMS and chat texts.", icon: "key" },
      { id: "data", label: "Keeping data", summary: "How long photos, chats and records are kept.", icon: "archive" },
      { id: "other", label: "Other", summary: "Settings this page doesn't group yet.", icon: "wrench" },
    ]),
  ),
  // UI13-3: the Orders page asks which filters to show.
  http.get(`${API}/api/admin/preferences/orders-filters`, () =>
    HttpResponse.json({ filters: ["date", "status", "area", "payment", "problem"] }),
  ),
);

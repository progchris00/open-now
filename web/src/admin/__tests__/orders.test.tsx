import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { LOW_CASH, orderKey, OrdersDesk, ridersFor, ridersLeft, stepsOf } from "../orders/OrdersDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/orders",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const RIDERS = [
  { id: 1, name: "Juan", area: 1, area_name: "Kalibo", status: "approved", online: false, cash_on_hand: "900.00", mobile: "+639170000001" },
  { id: 2, name: "Maria", area: 1, area_name: "Kalibo", status: "approved", online: true, cash_on_hand: "200.00", mobile: "+639170000002" },
  { id: 3, name: "Pedro", area: 1, area_name: "Kalibo", status: "approved", online: true, cash_on_hand: "800.00", mobile: "+639170000003" },
  { id: 4, name: "Away", area: 2, area_name: "Numancia", status: "approved", online: true, cash_on_hand: "0", mobile: "+639170000004" },
  { id: 5, name: "New", area: 1, area_name: "Kalibo", status: "pending", online: true, cash_on_hand: "0", mobile: "+639170000005" },
];
const DISPATCH = [
  { id: 41, status: "ready", shop_name: "Kape Kalibo", area: 1, barangay: "Poblacion", total: "250.00", needs_dispatch: true, created_at: new Date(Date.now() - 25 * 60_000).toISOString() },
  { id: 42, status: "accepted", shop_name: "Inasal Haus", area: 1, barangay: "Andagao", total: "120.00", needs_dispatch: false, created_at: new Date().toISOString() },
];
const T = "2026-12-08T11:00:00+08:00";
const TIMELINE = {
  id: 41, status: "ready", shop: 1, shop_name: "Kape Kalibo", rider: null,
  items: [{ id: 1, name: "Iced coffee", options: ["Large"], note: "Less ice", unit_price: "100.00", quantity: 2, line_total: "200.00" }],
  items_total: "200.00", delivery_fee: "40.00", service_fee: "10.00", discount: "0", total: "250.00", bill: "500.00", change: "250.00",
  customer_name: "Lea", customer_mobile: "+639171112222", barangay: "Poblacion", landmark: "Near the church",
  needs_dispatch: true, cash_issue: "", has_pickup_photo: false, created_at: T,
  history: [{ status: "accepted", changed_at: "2026-12-08T11:01:00+08:00", reason: "" }],
  cash: [{ amount: "250.00", type: "order_payment", from_party: "customer", to_party: "rider", reason: "", created_at: "2026-12-08T11:30:00+08:00" }],
  offers: [{ rider: 9, result: "timeout", sent_at: "2026-12-08T11:05:00+08:00", answered_at: null }],
  audit: {},
};
let browsed: URLSearchParams[] = [];
let assigns: unknown[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  assigns = [];
  browsed = [];
  localStorage.clear();
  server.use(
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json(DISPATCH)),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json(RIDERS)),
    http.get(`${API}/api/admin/orders`, ({ request }) => {
      const q = new URL(request.url).searchParams.get("q") ?? "";
      const rows = [
        { id: 41, status: "ready", shop_name: "Kape Kalibo", customer_mobile: "+639171112222", total: "250.00" },
        { id: 7, status: "delivered", shop_name: "Inasal Haus", customer_mobile: "+639173334444", total: "99.00" },
      ];
      return HttpResponse.json(rows.filter((r) => !q || String(r.id).includes(q) || r.shop_name.includes(q)));
    }),
    http.get(`${API}/api/admin/orders/browse`, ({ request }) => {
      browsed.push(new URL(request.url).searchParams);
      const view = new URL(request.url).searchParams.get("view");
      const q = new URL(request.url).searchParams.get("q") ?? "";
      const all = [
        { id: 41, created_at: new Date(Date.now() - 25 * 60_000).toISOString(), status: "ready", shop_name: "Kape Kalibo", area: "Kalibo", barangay: "Poblacion", customer_name: "Ana Cruz", customer_mobile: "+639171112222", total: "250.00", payment_method: "cod", needs_rider: true },
        { id: 7, created_at: "2026-12-09T03:00:00Z", status: "delivered", shop_name: "Inasal Haus", area: "Kalibo", barangay: "Andagao", customer_name: "", customer_mobile: "+639173334444", total: "99.00", payment_method: "online", needs_rider: false },
      ];
      const rows = all.filter((r) => (view !== "needs_rider" || r.needs_rider) && (!q || String(r.id).includes(q) || r.shop_name.includes(q)));
      return HttpResponse.json({ count: rows.length, page: 1, page_size: 50, views: { needs_rider: 1, in_progress: 1, delivered: 1, ended: 0 }, results: rows });
    }),
    http.get(`${API}/api/admin/preferences/orders-table`, () =>
      HttpResponse.json({ columns: ["id", "placed", "shop", "location", "customer", "status", "total"].map((key) => ({ key })) }),
    ),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 1, lng: 1, radius_km: "5.00" }])),
    http.get(`${API}/api/admin/orders/41`, () => HttpResponse.json(TIMELINE)),
    http.post(`${API}/api/admin/orders/41/assign`, async ({ request }) => {
      assigns.push(await request.json());
      return HttpResponse.json({ ...DISPATCH[0] });
    }),
  );
});

function render(initialId: number | null = null) {
  return renderWithQuery(
    <AdminRoot>
      <OrdersDesk initialId={initialId} />
    </AdminRoot>,
  );
}

describe("orders helpers (UI4-4)", () => {
  it("riders for an order: approved, same area, online first, then most cash", () => {
    expect(ridersFor({ area: 1 }, RIDERS as never).map((r) => r.name)).toEqual(["Pedro", "Maria", "Juan"]);
  });

  it("reads order-N only", () => {
    expect(orderKey("order-41")).toBe(41);
    expect(orderKey("case-41")).toBeNull();
    expect(orderKey(null)).toBeNull();
  });

  it("one timeline, oldest first, in words", () => {
    const steps = stepsOf(TIMELINE as never);
    expect(steps.map((s) => s.kind)).toEqual(["status", "offer", "cash"]);
    expect(steps[1].title).toBe("Offer to rider 9: timeout");
    expect(steps[2].title).toBe("₱250.00 order payment");
    expect(steps[2].detail).toBe("customer to rider");
  });
});

describe("orders page (UI4-4)", () => {
  it("one table: customer name and phone, Status not State, quiet total", async () => {
    render();
    const table = await screen.findByRole("table", { name: "Orders" });
    const headers = within(table).getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(expect.arrayContaining(["Order", "Placed", "Shop", "Location", "Customer", "Status", "Total"]));
    expect(headers).not.toContain("State");
    const row = within(table).getByRole("row", { name: "Order #41" });
    expect(within(row).getByText("Ana Cruz")).toBeTruthy();
    expect(within(row).getByText("+63 917 111 2222")).toBeTruthy();
    expect(within(row).getByText("Needs a rider").className).toContain("text-ad-amber-ink");
    expect(within(table).getByRole("row", { name: "Order #7" }).textContent).toContain("No name");
  });

  it("quick views: Needs a rider is in the Show list with its count; the waiting column shows there", async () => {
    nav.search = "view=needs_rider";
    render();
    // UI24-1: the views are the Show list on the left; search and filters sit in the bar above.
    const rail = await screen.findByRole("region", { name: "Views" });
    const chip = await within(rail).findByRole("radio", { name: /Needs a rider\s*1/ });
    expect(chip.getAttribute("aria-checked")).toBe("true");
    expect(within(screen.getByRole("search", { name: "Search and filters" })).getByRole("searchbox", { name: "Find an order" })).toBeTruthy();
    const table = await screen.findByRole("table", { name: "Orders" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toContain("Waiting");
    expect(within(table).getByRole("row", { name: "Order #41" }).textContent).toContain("25 min");
    expect(browsed.at(-1)!.get("view")).toBe("needs_rider");
  });

  it("tiles on top: today's figures; Needs a rider opens that view (UI25-3)", async () => {
    server.use(
      http.get(`${API}/api/admin/orders/summary`, () =>
        HttpResponse.json({ orders_today: 12, same_day_last_week: 10, needs_rider: 2, in_progress: 4, delivered_today: 7, ended_today: 1 }),
      ),
    );
    nav.search = "";
    render();
    const tiles = await screen.findByRole("group", { name: "Orders at a glance" });
    expect(await within(tiles).findByText("12")).toBeTruthy();
    expect(within(tiles).getByText(/▲ 20% vs last week/)).toBeTruthy();
    expect(within(tiles).getByText("Needs a rider now")).toBeTruthy();
    expect(within(tiles).getByText("Delivered today")).toBeTruthy();
  });

  it("choosing a view keeps the search and filters but drops the page", async () => {
    nav.search = "view=delivered&area=1&page=3";
    const user = userEvent.setup();
    render();
    const rail = await screen.findByRole("region", { name: "Views" });
    await user.click(await within(rail).findByRole("radio", { name: /In progress/ }));
    const url = String(router.replace.mock.calls.at(-1)?.[0] ?? router.push.mock.calls.at(-1)?.[0]);
    expect(url).toContain("view=in_progress");
    expect(url).toContain("area=1");
    expect(url).not.toContain("page=3");
  });

  it("the old ?tab=needs-rider link lands on the Needs-a-rider view", async () => {
    nav.search = "tab=needs-rider";
    render();
    await screen.findByRole("table", { name: "Orders" });
    expect(browsed.at(-1)!.get("view")).toBe("needs_rider");
  });

  it("filters go into the address and to the server; Clear resets them", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("table", { name: "Orders" });
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26-2: filters open in a popup
    await user.selectOptions(screen.getByLabelText("Status"), "delivered");
    expect(router.replace).toHaveBeenLastCalledWith("/admin/orders?status=delivered", { scroll: false });
    nav.search = "status=delivered&payment=online&date=7d&area=1";
    render();
    await vi.waitFor(() => {
      const last = browsed.at(-1)!;
      expect(last.get("status")).toBe("delivered");
      expect(last.get("payment")).toBe("online");
      expect(last.get("area")).toBe("1");
      expect(last.get("from")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
    await user.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    expect(router.replace).toHaveBeenLastCalledWith("/admin/orders", { scroll: false });
  });

  it("UI11-5: columns come from Settings: order, names and added columns", async () => {
    server.use(
      http.get(`${API}/api/admin/preferences/orders-table`, () =>
        HttpResponse.json({ columns: [{ key: "id" }, { key: "status", label: "State of order" }, { key: "customer" }, { key: "rider" }] }),
      ),
    );
    render();
    const table = await screen.findByRole("table", { name: "Orders" });
    await vi.waitFor(() =>
      expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Order", "State of order", "Customer", "Rider"]),
    );
    expect(screen.queryByRole("button", { name: "Columns" })).toBeNull();
    expect(screen.getByRole("link", { name: "Choose columns" }).getAttribute("href")).toBe("/admin/settings?section=orders-page&tab=columns");
  });

  it("a row opens its drawer through the URL", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "#41" }));
    expect(router.replace).toHaveBeenCalledWith("/admin/orders?open=order-41", { scroll: false });
  });

  it("the drawer: items, money, landmark, call link, timeline", async () => {
    nav.search = "open=order-41";
    render();
    const drawer = await screen.findByRole("dialog", { name: "Order #41" });
    expect(await within(drawer).findByText("2 × Iced coffee")).toBeTruthy();
    expect(within(drawer).getByText("(Large)")).toBeTruthy();
    expect(within(drawer).getByText("Note: Less ice")).toBeTruthy();
    expect(within(drawer).getByText("Landmark: Near the church")).toBeTruthy();
    expect(within(drawer).getByRole("link", { name: "Call +639171112222" }).getAttribute("href")).toBe("tel:+639171112222");
    // UI11-4: the full log is gone; delivery and payment details sit at the bottom.
    expect(within(drawer).queryByText(/Full log/)).toBeNull();
    expect(within(drawer).getByRole("region", { name: "Delivery details" })).toBeTruthy();
    expect(within(drawer).getByRole("region", { name: "Payment details" })).toBeTruthy();
    expect(within(drawer).queryByText("Discount")).toBeNull();
  });

  it("the old ?id= link still opens the order", async () => {
    render(41);
    expect(await screen.findByRole("dialog", { name: "Order #41" })).toBeTruthy();
  });

  it("assign: confirm shows before and after, sends once, toasts", async () => {
    nav.search = "open=order-41";
    const user = userEvent.setup();
    render();
    const drawer = await screen.findByRole("dialog", { name: "Order #41" });
    const select = await within(drawer).findByLabelText("Rider");
    const options = within(select).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual([
      "Choose a rider",
      "Pedro, online, ₱800 on hand",
      "Maria, online, ₱200 on hand (low cash)",
      "Juan, offline, ₱900 on hand",
    ]);
    await user.selectOptions(select, "1");
    await user.click(within(drawer).getByRole("button", { name: "Assign rider" }));
    const dialog = screen.getByRole("alertdialog", { name: "Assign Juan to order #41?" });
    expect(within(dialog).getByText("No rider")).toBeTruthy();
    expect(within(dialog).getByText("Juan is offline right now.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Assign rider" }));
    expect(await screen.findByText("Rider assigned to order #41")).toBeTruthy();
    expect(assigns).toEqual([{ rider: 1 }]);
  });

  it("two admins at once: the server's reason, and the list refreshes", async () => {
    nav.search = "open=order-41";
    server.use(
      http.post(`${API}/api/admin/orders/41/assign`, () =>
        HttpResponse.json({ code: "taken", detail: "This order already has a rider." }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    render();
    const drawer = await screen.findByRole("dialog", { name: "Order #41" });
    await user.selectOptions(await within(drawer).findByLabelText("Rider"), "3");
    await user.click(within(drawer).getByRole("button", { name: "Assign rider" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Assign rider" }));
    expect((await within(drawer).findByRole("alert")).textContent).toBe("This order already has a rider. The list is refreshed.");
  });

  it("search goes to the server, with an empty result in words", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("table", { name: "Orders" });
    await user.type(screen.getByLabelText("Find an order"), "zzz");
    expect(await screen.findByText("No orders match these filters.")).toBeTruthy();
  });

  it("orders down: a retry", async () => {
    server.use(http.get(`${API}/api/admin/orders/browse`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("Orders could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("rider cash and hold (UI5-1)", () => {
  it("left online after a hold counts others in the area", () => {
    expect(ridersLeft({ id: 2, area: 1 }, RIDERS as never)).toBe(1);
    expect(ridersLeft({ id: 4, area: 2 }, RIDERS as never)).toBe(0);
    expect(LOW_CASH).toBe(500);
  });

  it("low cash warns; hold confirms with who is left and sends paused + reason", async () => {
    nav.search = "open=order-41";
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/api/admin/riders/2/status`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...RIDERS[1], status: "paused", online: false });
      }),
    );
    const user = userEvent.setup();
    render();
    const drawer = await screen.findByRole("dialog", { name: "Order #41" });
    await user.selectOptions(await within(drawer).findByLabelText("Rider"), "2");
    expect(within(drawer).getByText(/Maria has ₱200 on hand and may not have change/)).toBeTruthy();
    await user.click(within(drawer).getByRole("button", { name: "Hold rider" }));
    const dialog = screen.getByRole("alertdialog", { name: "Hold Maria?" });
    expect(within(dialog).getByText(/1 other rider is online in this area\./)).toBeTruthy();
    await user.click(within(dialog).getByLabelText("Not enough cash for change"));
    await user.click(within(dialog).getByRole("button", { name: "Hold rider" }));
    await vi.waitFor(() => expect(sent).toEqual([{ status: "paused", reason: "Not enough cash for change", hold: "2h" }]));
  });

  it("UI10-4 hold length: 2 hours by default; choose another and the dialog says so", async () => {
    nav.search = "open=order-41";
    const sent: unknown[] = [];
    server.use(
      http.post(`${API}/api/admin/riders/2/status`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...RIDERS[1], status: "paused", online: false });
      }),
    );
    const user = userEvent.setup();
    render();
    const drawer = await screen.findByRole("dialog", { name: "Order #41" });
    await user.selectOptions(await within(drawer).findByLabelText("Rider"), "2");
    const length = within(drawer).getByLabelText("Hold for") as HTMLSelectElement;
    expect(length.value).toBe("2h");
    await user.selectOptions(length, "eod");
    await user.click(within(drawer).getByRole("button", { name: "Hold rider" }));
    const dialog = screen.getByRole("alertdialog", { name: "Hold Maria?" });
    expect(within(dialog).getByText(/until the end of today/)).toBeTruthy();
    await user.click(within(dialog).getByLabelText("Not enough cash for change"));
    await user.click(within(dialog).getByRole("button", { name: "Hold rider" }));
    await vi.waitFor(() => expect(sent).toEqual([{ status: "paused", reason: "Not enough cash for change", hold: "eod" }]));
  });

  it("UI42-2 the order dialog says the shop and how long it has waited", async () => {
    nav.search = "open=order-41";
    render();
    const dialog = await screen.findByRole("dialog", { name: "Order #41" });
    expect(await within(dialog).findByText("Kape Kalibo, waiting 25 min")).toBeTruthy();
  });

  it("UI43-3 from 1280 px the order opens in the wide pane docked beside the list, not a modal", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("1280px"),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      nav.search = "open=order-41";
      render();
      const pane = await screen.findByRole("dialog", { name: "Order #41" });
      expect(pane.getAttribute("aria-modal")).toBeNull();
      expect(pane.closest("[data-pane='wide']")).toBeTruthy();
      expect(await within(pane).findByText("Kape Kalibo, waiting 25 min")).toBeTruthy();
      expect(screen.getByRole("table", { name: "Orders" })).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

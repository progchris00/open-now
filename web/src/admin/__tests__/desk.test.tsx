import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { Desk } from "../desk/Desk";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn() }) }));

const TILES = { orders_today: 24, delivered_today: 21, open_orders: 3, riders_online: 1, paused_areas: 1 };
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function serve(tiles = TILES) {
  server.use(
    http.get(`${API}/api/admin/dashboard`, () => HttpResponse.json({ tiles, inbox: [] })),
    http.get(`${API}/api/admin/live-map`, () => HttpResponse.json({ orders: [], riders: [], riders_online: 0 })),
    http.get(`${API}/api/admin/stats`, () =>
      HttpResponse.json({
        orders: 24, orders_last_week: 20, sales: "0.00", sales_last_week: "0.00", cancelled_share: null, delivery_minutes: null,
        per_hour: Array(24).fill(0), per_hour_last_week: Array(24).fill(0), top_shops: [], riders_online: 1,
        cash_with_riders: "0.00", bills_due: "0.00", bills_collected_this_month: "0.00",
      }),
    ),
    http.get(`${API}/api/admin/areas`, () =>
      HttpResponse.json([
        { id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00" },
        { id: 2, name: "Banga", province: "Aklan", lat: 11.64, lng: 122.33, radius_km: "3.00", paused: true },
      ]),
    ),
    http.get(`${API}/api/admin/preferences/dashboard`, () =>
      HttpResponse.json({ figures: ["orders", "sales", "delivery_minutes", "cancelled_share"], cash: ["cash_with_riders", "bills_collected_this_month", "bills_due"] }),
    ),
    http.get(`${API}/api/admin/area-waits`, () => HttpResponse.json([])),
    // UI42-2: the Needs you now queues.
    http.get(`${API}/api/admin/orders/summary`, () =>
      HttpResponse.json({ orders_today: 24, same_day_last_week: 20, needs_rider: 0, in_progress: 3, delivered_today: 21, ended_today: 0 }),
    ),
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/glance`, () =>
      HttpResponse.json({ period: "day", as_of: new Date().toISOString(), labels: ["a", "b"], riders: [1, 2], customers: [1, 1], shops: [3, 3], customers_total: 2 }),
    ),
    http.get(`${API}/api/admin/audit`, () =>
      HttpResponse.json([
        { id: 9, what: "area.updated", target_type: "area", target_id: "2", before: {}, after: {}, who_label: "Ana", when: ago(5) },
      ]),
    ),
  );
}

function render() {
  return renderWithQuery(
    <AdminRoot>
      <Desk />
    </AdminRoot>,
  );
}

beforeEach(() => serve());

const after = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("dashboard layout (UI6-4)", () => {
  it("header: the title and a paused-areas chip; no Today sentence, no Next up", async () => {
    render();
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    expect(await screen.findByText("1 area paused")).toBeTruthy();
    expect(screen.queryByText(/Today:/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Next up" })).toBeNull();
    expect(screen.queryByText("Nothing is waiting.")).toBeNull();
  });

  it("figures, then the map, then per hour beside top shops; cash & payments last; activity on the right", async () => {
    render();
    const figures = await screen.findByLabelText("Today so far");
    const map = screen.getByRole("heading", { name: "Live map" });
    const hour = screen.getByRole("heading", { name: "Orders per hour" });
    const top = screen.getByRole("heading", { name: "Top shops today" });
    const cash = screen.getByRole("heading", { name: "Cash & payments" });
    const activity = screen.getByRole("complementary", { name: "Recent activity" });
    expect(after(figures, map) && after(map, hour) && after(hour, top) && after(top, cash)).toBe(true);
    // UI7-5: two columns on wide screens; cash stays in the main one so it can never run under the rail.
    const main = cash.closest("[data-column='main']")!;
    expect(main.contains(figures) && main.contains(map) && main.contains(hour)).toBe(true);
    const side = activity.closest("[data-column='side']")!;
    expect(side.className).toContain("xl:sticky");
    const glance = screen.getByRole("region", { name: "At a glance" });
    expect(side.contains(glance) && after(glance, activity)).toBe(true);
    // Phones and tablets: the glance and activity come right after the map.
    expect(glance.className).toContain("order-3");
    expect(activity.className).toContain("order-4");
    expect(hour.closest("[class*='order-5']")).toBeTruthy();
  });

  it("the figures are one compact strip, not four cards", async () => {
    render();
    const strip = await screen.findByLabelText("Today so far");
    expect(strip.className).toContain("@2xl:grid-cols-4");
    expect(strip.parentElement!.className).toContain("@container");
    expect(strip.parentElement!.className).toContain("rounded-xl");
    expect(strip.querySelectorAll(".rounded-xl")).toHaveLength(0);
  });

  it("the live map names paused areas; recent activity says what was done", async () => {
    render();
    expect(await screen.findByText("Areas: Kalibo, Banga (paused).")).toBeTruthy();
    expect(await screen.findByText("Updated an area")).toBeTruthy();
  });

  it("dashboard call down: no chip, the rest still loads", async () => {
    server.use(http.get(`${API}/api/admin/dashboard`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByRole("heading", { name: "Recent activity" })).toBeTruthy();
    expect(await screen.findByLabelText("Today so far")).toBeTruthy();
    expect(screen.queryByText(/paused$/)).toBeNull();
  });
});

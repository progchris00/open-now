import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { actionFor, Desk, NEXT_UP, waited } from "../desk/Desk";

const TILES = { orders_today: 24, delivered_today: 21, open_orders: 3, riders_online: 1, paused_areas: 1 };
const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

function serve(inbox: unknown[], tiles = TILES) {
  server.use(
    http.get(`${API}/api/admin/dashboard`, () => HttpResponse.json({ tiles, inbox })),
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

beforeEach(() => serve([]));

describe("desk helpers (UI4-3)", () => {
  it.each([
    [0, "0 min"],
    [59, "59 min"],
    [60, "1 h"],
    [125, "2 h 5 min"],
    [24 * 60, "1 day"],
    [3 * 24 * 60 + 5, "3 days"],
    [-5, "0 min"],
  ])("waited %i minutes is %s", (minutes, text) => {
    expect(waited(new Date(now - minutes * 60_000).toISOString(), now)).toBe(text);
  });

  it("one action per kind; unknown kinds open the order", () => {
    expect(actionFor({ kind: "shop_approval", id: 3 })).toEqual({ label: "Review shop", href: "/admin/approvals" });
    expect(actionFor({ kind: "cash_problem", id: 8 })).toEqual({ label: "Check cash", href: "/admin/money?open=case-8" });
    expect(actionFor({ kind: "needs_rider", id: 41 })).toEqual({ label: "Open order", href: "/admin/orders?open=order-41" });
  });
});

describe("desk (UI4-3)", () => {
  it("today in one line, with paused areas in red; then the numbers", async () => {
    render();
    const line = await screen.findByText(/Today:/);
    expect(line.textContent).toBe("Today: 24 orders, 21 delivered, 3 on the way. 1 rider online. 1 area is paused.");
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    expect(await screen.findByLabelText("Today so far")).toBeTruthy();
  });

  it("next up: oldest first, capped, each with its action", async () => {
    const inbox = Array.from({ length: NEXT_UP + 2 }, (_, i) => ({
      kind: i === 0 ? "cash_problem" : "shop_approval",
      id: i + 1,
      title: `Item ${i + 1}`,
      detail: "detail",
      since: ago(i === 0 ? 5 : 100 + i),
    }));
    serve(inbox);
    render();
    const list = within((await screen.findByRole("heading", { name: "Next up" })).closest("section")!).getByRole("list");
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(NEXT_UP);
    expect(rows[0].textContent).toContain("Item 12");
    expect(rows[0].textContent).toContain("1 h 51 min");
    expect(screen.getByText(`Oldest ${NEXT_UP} of ${NEXT_UP + 2}`)).toBeTruthy();
    expect(screen.queryByText("Item 1")).toBeNull();
    expect(within(rows[0]).getByRole("link", { name: "Review shop" }).getAttribute("href")).toBe("/admin/approvals");
  });

  it("nothing waiting: a calm empty state", async () => {
    render();
    expect(await screen.findByText("Nothing is waiting.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Next up" })).toBeNull();
  });

  it("areas plan names paused areas; recent activity says who did what", async () => {
    render();
    expect((await screen.findByRole("group", { name: /Areas:/ })).getAttribute("aria-label")).toBe("Areas: Kalibo, Banga (paused)");
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(await screen.findByText(/^Ana: /)).toBeTruthy();
    expect(screen.getByText(/area #2, 5 min ago/)).toBeTruthy();
  });

  it("dashboard down: a retry; the rest still loads", async () => {
    server.use(http.get(`${API}/api/admin/dashboard`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("The desk could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Recent activity" })).toBeTruthy();
  });
});

describe("live dots on the areas plan (UI5-1)", () => {
  it("orders link to their drawer, coloured by rider; the key counts them", async () => {
    server.use(
      http.get(`${API}/api/admin/live-map`, () =>
        HttpResponse.json({
          orders: [
            { id: 41, status: "ready", shop: "Kape", shop_lat: 11.7, shop_lng: 122.36, drop_lat: 11.701, drop_lng: 122.368, has_rider: false },
            { id: 42, status: "with_rider", shop: "Inasal", shop_lat: 11.71, shop_lng: 122.37, drop_lat: null, drop_lng: null, has_rider: true },
          ],
          riders: [{ id: 3, name: "Pedro", lat: 11.7, lng: 122.36, seen_at: "2026-12-09T01:00:00Z" }],
          riders_online: 2,
        }),
      ),
    );
    render();
    const dot = await screen.findByRole("link", { name: "Order #41, Kape, needs a rider" });
    expect(dot.getAttribute("href")).toBe("/admin/orders?open=order-41");
    expect(screen.getByText("Needs a rider (1)")).toBeTruthy();
    expect(screen.getByText("Order with rider (1)")).toBeTruthy();
    expect(screen.getByText("Rider (2 online)")).toBeTruthy();
  });
});

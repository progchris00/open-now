import { render as plain, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { Desk } from "../desk/Desk";
import { NeedsYou } from "../desk/NeedsYou";
import { Table } from "../ui/table";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const SUMMARY = { orders_today: 24, same_day_last_week: 20, needs_rider: 2, in_progress: 5, delivered_today: 21, ended_today: 1 };
const DISPATCH = [
  { id: 41, status: "ready", shop_name: "Kape Kalibo", area: 1, barangay: "Poblacion", total: "250.00", needs_dispatch: true, created_at: ago(8) },
  { id: 39, status: "ready", shop_name: "Inasal Haus", area: 1, barangay: "Andagao", total: "120.00", needs_dispatch: true, created_at: ago(22) },
  { id: 40, status: "accepted", shop_name: "Bakeshop", area: 1, barangay: "", total: "90.00", needs_dispatch: false, created_at: ago(30) },
];

function serveQueues(summary: object = SUMMARY, dispatch: object[] = DISPATCH) {
  server.use(
    http.get(`${API}/api/admin/orders/summary`, () => HttpResponse.json(summary)),
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json(dispatch)),
  );
}

function serveDesk(figures: string[], stats: object = {}) {
  serveQueues();
  server.use(
    http.get(`${API}/api/admin/dashboard`, () => HttpResponse.json({ tiles: { paused_areas: 0 }, inbox: [] })),
    http.get(`${API}/api/admin/live-map`, () => HttpResponse.json({ orders: [], riders: [], riders_online: 0 })),
    http.get(`${API}/api/admin/stats`, () =>
      HttpResponse.json({
        orders: 24, orders_last_week: 20, sales: "0.00", sales_last_week: "0.00", cancelled_share: null, delivery_minutes: null,
        per_hour: Array(24).fill(0), per_hour_last_week: Array(24).fill(0), top_shops: [], riders_online: 1, open_orders: 3,
        waiting_for_rider: 0, cash_with_riders: "0.00", bills_due: "0.00", bills_collected_this_month: "0.00", ...stats,
      }),
    ),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/dashboard`, () => HttpResponse.json({ figures, cash: ["cash_with_riders"] })),
    http.get(`${API}/api/admin/area-waits`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/glance`, () =>
      HttpResponse.json({ period: "day", as_of: new Date().toISOString(), labels: ["a", "b"], riders: [1, 2], customers: [1, 1], shops: [3, 3], customers_total: 2 }),
    ),
    http.get(`${API}/api/admin/audit`, () => HttpResponse.json([])),
  );
}

const inRoot = (node: React.ReactNode) => renderWithQuery(<AdminRoot>{node}</AdminRoot>);

beforeEach(() => localStorage.clear());

describe("Needs you now (UI42-2)", () => {
  it("the queues: needs a rider in amber when above zero, in progress, delivered today", async () => {
    serveQueues();
    inRoot(<NeedsYou />);
    const hero = await screen.findByRole("region", { name: "Needs you now" });
    const queues = await within(hero).findByRole("list", { name: "Orders right now" });
    const rider = await within(queues).findByRole("link", { name: "Needs a rider: 2" });
    expect(rider.getAttribute("href")).toBe("/admin/orders?view=needs_rider");
    expect(rider.getAttribute("data-warn")).toBe("true");
    expect(within(queues).getByRole("link", { name: "In progress: 5" }).getAttribute("data-warn")).toBeNull();
    expect(within(queues).getByRole("link", { name: "Delivered today: 21" })).toBeTruthy();
  });

  it("waiting longest: only orders without a rider, oldest first, each opens its order", async () => {
    serveQueues();
    inRoot(<NeedsYou />);
    const list = await screen.findByRole("list", { name: "Waiting longest" });
    const links = within(list).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/admin/orders?view=needs_rider&open=order-39",
      "/admin/orders?view=needs_rider&open=order-41",
    ]);
    expect(links[0].textContent).toContain("Inasal Haus");
    expect(within(links[0]).getByText("22 min").className).toContain("text-ad-amber-ink");
    expect(within(links[1]).getByText("8 min").className).not.toContain("text-ad-amber-ink");
  });

  it("nothing waiting: says so calmly, needs a rider is not amber", async () => {
    serveQueues({ ...SUMMARY, needs_rider: 0 }, []);
    inRoot(<NeedsYou />);
    expect(await screen.findByText("Every order has a rider.")).toBeTruthy();
    expect((await screen.findByRole("link", { name: "Needs a rider: 0" })).getAttribute("data-warn")).toBeNull();
  });

  it("counts down: an error with a retry, the waiting list still shows", async () => {
    serveQueues();
    server.use(http.get(`${API}/api/admin/orders/summary`, () => HttpResponse.json({}, { status: 500 })));
    inRoot(<NeedsYou />);
    expect(await screen.findByText("Order counts could not be loaded.")).toBeTruthy();
    expect(await screen.findByRole("list", { name: "Waiting longest" })).toBeTruthy();
  });

  it("the dashboard opens with it, before today's figures", async () => {
    serveDesk(["orders", "sales"]);
    inRoot(<Desk />);
    const hero = await screen.findByRole("region", { name: "Needs you now" });
    const figures = await screen.findByLabelText("Today so far");
    expect(hero.compareDocumentPosition(figures) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("figures that ask for action turn amber (UI42-2)", () => {
  it("waiting for a rider above zero gets the amber tile; a calm figure does not", async () => {
    serveDesk(["orders", "waiting_for_rider"], { waiting_for_rider: 3 });
    inRoot(<Desk />);
    const strip = await screen.findByLabelText("Today so far");
    const cells = strip.querySelectorAll("[data-figure]");
    const waiting = Array.from(cells).find((c) => c.textContent?.includes("3"))!;
    expect(waiting.getAttribute("data-warn")).toBe("true");
    expect(waiting.className).toContain("bg-ad-amber-soft");
    const orders = Array.from(cells).find((c) => c.textContent?.includes("24"))!;
    expect(orders.getAttribute("data-warn")).toBeNull();
  });
});

type Row = { id: number; status: string };
function rowsTable(rows: Row[]) {
  return (
    <Table<Row>
      caption="Things"
      rows={rows}
      columns={[{ key: "id", header: "Id", cell: (r) => `#${r.id}` }, { key: "status", header: "Status", cell: (r) => r.status }]}
      rowKey={(r) => r.id}
      rowLabel={(r) => `Thing ${r.id}`}
      rowVersion={(r) => r.status}
      empty="None"
    />
  );
}

describe("a live update highlights its row once (UI42-2)", () => {
  it("only a changed row is marked, never on first load", () => {
    const view = plain(rowsTable([{ id: 1, status: "ready" }, { id: 2, status: "ready" }]));
    expect(screen.getByRole("row", { name: "Thing 1" }).getAttribute("data-updated")).toBeNull();
    view.rerender(rowsTable([{ id: 1, status: "picked up" }, { id: 2, status: "ready" }]));
    expect(screen.getByRole("row", { name: "Thing 1" }).getAttribute("data-updated")).toBe("true");
    expect(screen.getByRole("row", { name: "Thing 2" }).getAttribute("data-updated")).toBeNull();
  });

  it("a new row arriving is marked too", () => {
    const view = plain(rowsTable([{ id: 1, status: "ready" }]));
    view.rerender(rowsTable([{ id: 3, status: "ready" }, { id: 1, status: "ready" }]));
    expect(screen.getByRole("row", { name: "Thing 3" }).getAttribute("data-updated")).toBe("true");
    expect(screen.getByRole("row", { name: "Thing 1" }).getAttribute("data-updated")).toBeNull();
  });
});

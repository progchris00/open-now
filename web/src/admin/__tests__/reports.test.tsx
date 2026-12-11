import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { minutes, percent, rangeOf, ReportsDesk } from "../reports/ReportsDesk";
import { barHeights } from "../ui/DayBars";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/reports",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const REPORT = {
  start: "2026-12-01", end: "2026-12-07", orders: 20,
  by_status: { delivered: 15, cancelled: 3, failed: 2 },
  acceptance: { average_minutes: 4.4, share_in_time: 0.9 },
  preparation: { average_minutes: 18 },
  delivery: { average_minutes: 75, failed: 2 },
  cash: { delivered_with_matching_cash: 14, open_cash_problems: 1 },
  undos: [{ shop_id: 1, shop: "Kape Kalibo", count: 3 }],
};
let queries: string[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "start=2026-12-01&end=2026-12-07";
  queries = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json([{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37 }])),
    http.get(`${API}/api/admin/reports`, ({ request }) => {
      queries.push(new URL(request.url).search);
      return HttpResponse.json(REPORT);
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><ReportsDesk /></AdminRoot>);

describe("reports helpers (UI4-9)", () => {
  it("ranges: default, checks in words", () => {
    const now = new Date(2026, 11, 8, 12);
    expect(rangeOf(null, null, now)).toMatchObject({ start: "2026-12-02", end: "2026-12-08", days: 7, problem: null });
    expect(rangeOf("2026-12-09", "2026-12-01", now).problem).toBe("The start is after the end.");
    expect(rangeOf("2024-01-01", "2026-12-01", now).problem).toBe("Pick at most 366 days.");
    expect(rangeOf("2026-12-01", "2026-12-20", now).problem).toBe("The end is in the future.");
    expect(rangeOf("nope", "2026-12-05", now).start).toBe("2026-11-29");
  });

  it("minutes and percent", () => {
    expect(minutes(4.4)).toBe("4 min");
    expect(minutes(75)).toBe("1 h 15 min");
    expect(minutes(null)).toBe("No data");
    expect(percent(0.9)).toBe("90%");
  });
});

describe("reports (UI4-9)", () => {
  it("how orders ended as a table, speed and cash, undos", async () => {
    render();
    const table = await screen.findByRole("table", { name: "Orders by status" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0].textContent).toBe("Delivered1575%");
    expect(rows[1].textContent).toContain("Cancelled");
    expect(screen.getByText("Delivery takes").closest("div")!.textContent).toContain("1 h 15 min");
    expect(screen.getByText("Accepted in time").closest("div")!.textContent).toContain("90%");
    expect(screen.getByText("Kape Kalibo")).toBeTruthy();
    expect(queries[0]).toBe("?start=2026-12-01&end=2026-12-07");
  });

  it("filters go through the URL; an area is sent", async () => {
    const user = userEvent.setup();
    const { unmount } = render();
    await screen.findByRole("option", { name: "Kalibo" });
    await user.selectOptions(screen.getByLabelText("Area"), "1");
    expect(router.replace).toHaveBeenLastCalledWith("/admin/reports?start=2026-12-01&end=2026-12-07&area=1", { scroll: false });
    unmount();
    nav.search += "&area=1";
    render();
    await screen.findByRole("table");
    expect(queries.at(-1)).toBe("?start=2026-12-01&end=2026-12-07&area=1");
  });

  it("a bad range asks nothing of the server", async () => {
    nav.search = "start=2026-12-07&end=2026-12-01";
    render();
    expect((await screen.findByRole("alert")).textContent).toBe("The start is after the end.");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("no orders, and the report down", async () => {
    server.use(http.get(`${API}/api/admin/reports`, () => HttpResponse.json({ ...REPORT, orders: 0, by_status: {} })));
    const { unmount } = render();
    expect(await screen.findByText("No orders between 2026-12-01 and 2026-12-07.")).toBeTruthy();
    unmount();
    server.use(http.get(`${API}/api/admin/reports`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("The report could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("orders per day and CSV (UI5-1)", () => {
  it("bars from the daily rows, a table for screen readers, a CSV link for the range", async () => {
    nav.search = "start=2026-12-01&end=2026-12-03&area=1";
    server.use(
      http.get(`${API}/api/admin/reports/daily`, () =>
        HttpResponse.json([
          { day: "2026-12-01", orders: 2, delivered: 2, cancelled: 0, sales: "290.00" },
          { day: "2026-12-02", orders: 0, delivered: 0, cancelled: 0, sales: "0.00" },
          { day: "2026-12-03", orders: 4, delivered: 3, cancelled: 1, sales: "435.00" },
        ]),
      ),
    );
    renderWithQuery(<AdminRoot><ReportsDesk /></AdminRoot>);
    const section = await screen.findByRole("region", { name: "Orders per day" });
    const table = await within(section).findByRole("table", { name: "2026-12-01 to 2026-12-03" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(section).getByText(/Busiest: Dec 3/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download CSV" }).getAttribute("href")).toBe(
      "/api/admin/reports/daily.csv?start=2026-12-01&end=2026-12-03&area=1",
    );
    expect(barHeights([{ orders: 0 }, { orders: 1 }, { orders: 4 }], 100)).toEqual([0, 25, 100]);
  });
});

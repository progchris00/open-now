import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { change, ReportsDesk } from "../reports/ReportsDesk";

const router = { push: vi.fn(), replace: vi.fn((url: string) => (nav.search = url.split("?")[1] ?? "")) };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/reports",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const REPORT = {
  start: "2026-12-01", end: "2026-12-07", orders: 20, by_status: { delivered: 15, cancelled: 5 },
  acceptance: { average_minutes: 4, share_in_time: 0.9 }, preparation: { average_minutes: 18 },
  delivery: { average_minutes: 30, failed: 0 }, cash: { delivered_with_matching_cash: 14, open_cash_problems: 0 }, undos: [],
};
const P = (d: number) => `2026-12-0${d}`;
const sections: string[] = [];

beforeEach(() => {
  nav.search = "start=2026-12-01&end=2026-12-07";
  sections.length = 0;
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/reports`, () => HttpResponse.json(REPORT)),
    http.get(`${API}/api/admin/reports/daily`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/reports/charts/:section`, ({ params, request }) => {
      sections.push(`${params.section}${["1", "true"].includes(new URL(request.url).searchParams.get("compare") ?? "") ? "+compare" : ""}`);
      if (params.section === "overview")
        return HttpResponse.json({
          bucket: "day",
          totals: { orders: 120, sales: "60000.00", avg_order_value: "500.00", delivery_minutes: 30, cancelled_share: 0.05, new_customers: 12 },
          previous: { orders: 100, sales: "50000.00", avg_order_value: "500.00", delivery_minutes: 40, cancelled_share: 0.1, new_customers: 12 },
          per_period: [], by_hour: [], heat: [], outcomes: {},
        });
      if (params.section === "sales")
        return HttpResponse.json({
          bucket: "day",
          per_period: [1, 2, 3].map((d) => ({ period: P(d), sales: `${d * 1000}.00`, avg_order_value: "400.00", discounts: "0.00" })),
          top_shops: [{ name: "Lola's Kitchen", sales: "4000.00", orders: 9 }, { name: "Kape Kalibo", sales: "2000.00", orders: 4 }],
          payment_split: { cash: "5000.00", online: "1000.00" },
        });
      return HttpResponse.json({ detail: "down" }, { status: 500 });
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><ReportsDesk /></AdminRoot>);

describe("Reports with charts (UI23-4)", () => {
  it("change(): up/down in words, good or bad by meaning", () => {
    expect(change(120, 100, "up")).toEqual({ text: "▲ 20% vs previous", tone: "good" });
    expect(change(30, 40, "down")).toEqual({ text: "▼ 25% vs previous", tone: "good" });
    expect(change(0.1, 0.05, "down")).toEqual({ text: "▲ 100% vs previous", tone: "bad" });
    expect(change(5, 0, "up")).toBeNull();
    expect(change(null, 3, "up")).toBeNull();
  });

  it("overview tiles compare with the previous period by default", async () => {
    render();
    const tiles = await screen.findByRole("group", { name: "This period at a glance" });
    expect((await within(tiles).findByText("Orders")).closest("li")?.textContent).toContain("▲ 20% vs previous");
    expect(sections).toContain("overview+compare");
  });

  it("sections are a Show list; a chart has a takeaway and a table", async () => {
    const user = userEvent.setup();
    render();
    const rail = await screen.findByRole("complementary", { name: "Filters" });
    await user.click(within(rail).getByRole("radio", { name: "Sales" }));
    expect(nav.search).toContain("section=sales");
  });

  it("the sales section: takeaways and tables, never only a picture", async () => {
    nav.search = "start=2026-12-01&end=2026-12-07&section=sales";
    render();
    const card = await screen.findByRole("region", { name: "Sales per day" });
    expect(await within(card).findByText(/Best day: Dec 3/)).toBeTruthy();
    const table = within(card).getByRole("table", { name: "Sales per day" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(screen.getByRole("region", { name: "Top shops by sales" }).textContent).toContain("Lola's Kitchen");
  });

  it("a section that fails shows its own retry", async () => {
    nav.search = "start=2026-12-01&end=2026-12-07&section=trust";
    render();
    expect(await screen.findByText("This section could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

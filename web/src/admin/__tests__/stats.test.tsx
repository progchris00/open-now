import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { CashPanel, compare, FiguresStrip, HourChart, HourPanel, TopShopsPanel } from "../desk/Stats";

const ALL = () => (
  <AdminRoot>
    <FiguresStrip />
    <HourPanel />
    <TopShopsPanel />
    <CashPanel />
  </AdminRoot>
);

const hours = (pairs: Record<number, number>) => Array.from({ length: 24 }, (_, h) => pairs[h] ?? 0);
const STATS = {
  orders: 12, orders_last_week: 10, sales: "1450.00", sales_last_week: "1450.00",
  cancelled_share: 0.125, delivery_minutes: 31.6,
  per_hour: hours({ 9: 3, 11: 6, 12: 3 }), per_hour_last_week: hours({ 9: 2, 12: 4 }),
  top_shops: [{ id: 1, name: "Kape", orders: 7 }, { id: 2, name: "Inasal", orders: 5 }],
  riders_online: 3, cash_with_riders: "2400.00", bills_due: "900.00", bills_collected_this_month: "3000.00",
};

describe("dashboard stats (UI5-3)", () => {
  it("compares like with like, in words", () => {
    expect(compare(12, 10, "Tuesday")).toEqual({ text: "Up 20% on last Tuesday", tone: "up" });
    expect(compare(5, 10, "Tuesday")).toEqual({ text: "Down 50% on last Tuesday", tone: "down" });
    expect(compare(3, 3, "Tuesday").tone).toBe("flat");
    expect(compare(0, 0, "Tuesday").text).toBe("Same as last Tuesday");
    expect(compare(4, 0, "Tuesday").text).toBe("None by now last Tuesday");
  });

  it("figures, per hour, top shops and money; each panel links on", async () => {
    server.use(http.get(`${API}/api/admin/stats`, () => HttpResponse.json(STATS)));
    renderWithQuery(<ALL />);
    const today = await screen.findByLabelText("Today so far");
    expect(within(today).getByText("12")).toBeTruthy();
    expect(within(today).getByText(/Up 20% on last/)).toBeTruthy();
    expect(within(today).getByText("₱1,450.00")).toBeTruthy();
    expect(within(today).getByText("32 min")).toBeTruthy();
    expect(within(today).getByText("13%")).toBeTruthy();
    const top = await screen.findByRole("region", { name: "Top shops today" });
    expect(within(top).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["1Kape7", "2Inasal5"]);
    const money = screen.getByRole("region", { name: "Cash & payments" });
    expect(within(money).getByText("₱2,400.00")).toBeTruthy();
    expect(within(money).getByText("3 riders online")).toBeTruthy();
    expect(within(money).getByText("₱900.00").className).toContain("text-ad-amber-ink");
    expect(within(screen.getByRole("region", { name: "Orders per hour" })).getByRole("link", { name: "Reports" }).getAttribute("href")).toBe("/admin/reports");
  });

  it("the hour chart has a table for screen readers and names the busiest hour", () => {
    renderWithQuery(<HourChart today={STATS.per_hour} lastWeek={STATS.per_hour_last_week} now={13} />);
    expect(screen.getByText("Busiest so far: 11:00–12:00")).toBeTruthy();
    const table = screen.getByRole("table", { name: "Orders per hour, today and the same day last week" });
    const row = within(table).getByRole("row", { name: /^12:00/ });
    expect(row.textContent).toBe("12:0034");
  });

  it("stats down: its own retry, nothing else breaks", async () => {
    server.use(http.get(`${API}/api/admin/stats`, () => HttpResponse.json({}, { status: 500 })));
    renderWithQuery(<ALL />);
    expect(await screen.findByText("Today's numbers could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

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
  avg_order_value: "145.00", open_orders: 4, waiting_for_rider: 2, new_customers: 5, repeat_rate: 0.4,
  bills_overdue: "300.00", bills_overdue_count: 1, payments_to_check: 2, refunds_this_month: "0.00",
};

/** Money shows the sign in its own span (UI7-6), so match on the whole text. */
const money = (scope: HTMLElement, text: string) =>
  within(scope).getAllByText((_, el) => el?.tagName === "DD" && el.textContent === text)[0];

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/preferences/dashboard`, () =>
      HttpResponse.json({ figures: ["orders", "sales", "delivery_minutes", "cancelled_share"], cash: ["cash_with_riders", "bills_collected_this_month", "bills_due"] }),
    ),
  );
});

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
    expect(money(today, "₱1,450.00")).toBeTruthy();
    expect(money(today, "₱1,450.00").querySelector("span")!.textContent).toBe("₱");
    expect(within(today).getByText("32 min")).toBeTruthy();
    expect(within(today).getByText("13%")).toBeTruthy();
    const top = await screen.findByRole("region", { name: "Top shops today" });
    expect(within(top).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["1Kape7", "2Inasal5"]);
    const cash = screen.getByRole("region", { name: "Cash & payments" });
    expect(money(cash, "₱2,400.00")).toBeTruthy();
    expect(within(cash).getByText("3 riders online")).toBeTruthy();
    expect(money(cash, "₱900.00").className).toContain("text-ad-amber-ink");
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

describe("chosen figures (UI7-6)", () => {
  it("the strip and the cash panel show exactly the admin's choice, in order", async () => {
    server.use(
      http.get(`${API}/api/admin/stats`, () => HttpResponse.json(STATS)),
      http.get(`${API}/api/admin/preferences/dashboard`, () =>
        HttpResponse.json({ figures: ["waiting_for_rider", "avg_order_value", "repeat_rate"], cash: ["bills_overdue", "payments_to_check"] }),
      ),
    );
    renderWithQuery(<ALL />);
    const today = await screen.findByLabelText("Today so far");
    await within(today).findByText("Waiting for a rider");
    expect(within(today).getAllByRole("term").map((t) => t.textContent)).toEqual([
      "Waiting for a rider",
      "Average order value",
      "Repeat customers",
    ]);
    expect(today.className).toContain("@xl:grid-cols-3");
    expect(within(today).getByText("40%")).toBeTruthy();
    const cash = screen.getByRole("region", { name: "Cash & payments" });
    await within(cash).findByText("Overdue bills");
    expect(within(cash).getAllByRole("term").map((t) => t.textContent)).toEqual(["Overdue bills", "Payments to check"]);
    expect(within(cash).getByText("1 bill")).toBeTruthy();
  });
});

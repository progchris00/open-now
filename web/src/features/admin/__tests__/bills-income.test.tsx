import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { BillsScreen, lastFullMonth } from "../BillsScreen";

const row = (over: Record<string, unknown>) => ({
  shop_id: 1, shop_name: "Lola's Kitchen", delivered_orders: 3, income: "300.00", discounts: "20.00",
  online_income: "100.00", cash_income: "200.00", fees_owed: "314.00", bill_id: null, bill_status: "open",
  due_date: "2026-12-07", ...over,
});
const ROWS = [
  row({}),
  row({ shop_id: 2, shop_name: "Kape Tayo", income: "900.00", fees_owed: "50.00", bill_status: "overdue" }),
  row({ shop_id: 3, shop_name: "Bakery", income: "120.00", fees_owed: "400.00", bill_status: "paid" }),
];
const TOTALS = { delivered_orders: 9, income: "1320.00", discounts: "60.00", online_income: "300.00", cash_income: "600.00", fees_owed: "764.00" };

let months: string[] = [];

beforeEach(() => {
  months = [];
  server.use(
    http.get(`${API}/api/admin/bills`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/bills/income`, ({ request }) => {
      const month = new URL(request.url).searchParams.get("month")!;
      months.push(month);
      return HttpResponse.json({ month, so_far: month === "2026-12-01", rows: ROWS, totals: TOTALS });
    }),
    http.get(`${API}/api/admin/bills/income/2/orders`, () =>
      HttpResponse.json([
        { id: 88, created_at: "2026-11-04T03:00:00Z", items_total: "450.00", discount: "0.00", service_fee: "5.00", payment_method: "cod" },
      ]),
    ),
  );
});

const names = () => screen.getAllByRole("row").slice(1, -1).map((r) => r.getAttribute("aria-label"));

describe("BillsScreen income (AD3)", () => {
  it("defaults to the last full month", () => {
    expect(lastFullMonth(new Date(2026, 11, 6))).toBe("2026-11-01");
    expect(lastFullMonth(new Date(2027, 0, 15))).toBe("2026-12-01");
  });

  it("lists shops by income with totals and statuses", async () => {
    renderWithQuery(<BillsScreen />);
    await screen.findByRole("row", { name: "Kape Tayo" });
    expect(names()).toEqual(["Kape Tayo", "Lola's Kitchen", "Bakery"]);
    const totals = screen.getByRole("row", { name: "Totals" });
    expect(within(totals).getByText("₱1,320.00")).toBeTruthy();
    expect(within(screen.getByRole("row", { name: "Kape Tayo" })).getByText("Overdue")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Export CSV" }).getAttribute("href")).toMatch(/export=csv/);
  });

  it("sorts by amount owed and searches by name", async () => {
    renderWithQuery(<BillsScreen />);
    await screen.findByRole("row", { name: "Kape Tayo" });
    await userEvent.selectOptions(screen.getByLabelText("Sort by"), "fees_owed");
    expect(names()).toEqual(["Bakery", "Lola's Kitchen", "Kape Tayo"]);
    await userEvent.type(screen.getByLabelText("Search shop"), "kape");
    expect(names()).toEqual(["Kape Tayo"]);
  });

  it("opens a shop's orders for the month", async () => {
    renderWithQuery(<BillsScreen />);
    await userEvent.click(await screen.findByRole("button", { name: "Kape Tayo" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("#88")).toBeTruthy();
    expect(within(dialog).getByText("₱450.00")).toBeTruthy();
  });

  it("marks a running month as so far", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 3));
    renderWithQuery(<BillsScreen />);
    vi.useRealTimers();
    await screen.findByRole("row", { name: "Kape Tayo" });
    expect(months[0]).toBe("2026-12-01");
    expect(screen.getByText(/still running/)).toBeTruthy();
  });

  it("empty and error states", async () => {
    server.use(http.get(`${API}/api/admin/bills/income`, () => HttpResponse.json({ detail: "x" }, { status: 500 })));
    renderWithQuery(<BillsScreen />);
    expect(await screen.findByText("Bills could not be loaded.")).toBeTruthy();
  });
});

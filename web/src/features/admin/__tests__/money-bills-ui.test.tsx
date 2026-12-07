import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { BillsScreen } from "../BillsScreen";
import { CashPaymentsScreen } from "../CashPaymentsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/money" }));

const CASE = {
  id: 42, status: "ready", shop_name: "Lola's", total: "599.00", cash_issue: "Paid 500 only",
  created_at: "2026-11-30T10:00:00+08:00", cash: [],
};
const PAYMENT = {
  id: 41, shop_name: "Lola's Kitchen", total: "245.00", status: "new", payment_status: "disputed",
  problem: "not_received", payment_due_at: null, refund_due_at: null, created_at: "2026-12-06T02:00:00Z",
};
const row = (over: Record<string, unknown>) => ({
  shop_id: 1, shop_name: "Lola's Kitchen", delivered_orders: 3, income: "300.00", discounts: "20.00",
  online_income: "100.00", cash_income: "200.00", fees_owed: "314.00", bill_id: null, bill_status: "open",
  due_date: "2026-12-07", ...over,
});

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/cash-cases`, () => HttpResponse.json([CASE])),
    http.get(`${API}/api/admin/money/payments`, () => HttpResponse.json({ results: [PAYMENT, { ...PAYMENT, id: 43 }], next_page: null })),
    http.get(`${API}/api/admin/money/returns`, () => HttpResponse.json({ results: [], next_page: null })),
    http.get(`${API}/api/admin/money/totals`, ({ request }) =>
      HttpResponse.json({
        date: new URL(request.url).searchParams.get("date"), cash_collected: "1450.00", paid_to_shops: "1000.00",
        delivery_fees: "400.00", return_fees: "30.00", openow_fees: "50.00", delivered_orders: 10,
      }),
    ),
    http.get(`${API}/api/admin/bills`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/bills/income`, ({ request }) =>
      HttpResponse.json({
        month: new URL(request.url).searchParams.get("month"),
        so_far: false,
        rows: [row({}), row({ shop_id: 2, shop_name: "Kape Tayo", bill_status: "overdue" }), row({ shop_id: 3, shop_name: "Bakery", bill_status: "paid" })],
        totals: { delivered_orders: 9, income: "1320.00", discounts: "60.00", online_income: "300.00", cash_income: "600.00", fees_owed: "764.00" },
      }),
    ),
  );
});

describe("Cash & payments (UI3-6)", () => {
  it("has a page header and shows how many wait in each view", async () => {
    renderWithQuery(<CashPaymentsScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Cash & payments" })).toBeTruthy();
    const cash = screen.getByRole("tab", { name: "Cash problems" });
    expect(await within(cash).findByText("1")).toBeTruthy();
    const payments = screen.getByRole("tab", { name: "Online payments" });
    expect(await within(payments).findByText("2")).toBeTruthy();
  });

  it("day totals are figure tiles", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CashPaymentsScreen />);
    await user.click(screen.getByRole("tab", { name: "Day totals" }));
    const panel = screen.getByRole("tabpanel");
    const tile = (await within(panel).findByText("Cash collected by riders")).closest("[data-tone]")!;
    expect(within(tile as HTMLElement).getByText("₱1,450.00")).toBeTruthy();
  });

  it("a cash problem stands out as a callout with a link to its order", async () => {
    renderWithQuery(<CashPaymentsScreen />);
    const card = (await screen.findByText("Paid 500 only")).closest("article")!;
    expect(within(card).getByRole("link", { name: "Order #42" }).getAttribute("href")).toBe("/admin/orders?id=42");
  });
});

describe("Monthly bills (UI3-6)", () => {
  it("summarises the month above the table", async () => {
    renderWithQuery(<BillsScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Monthly bills" })).toBeTruthy();
    const summary = await screen.findByRole("group", { name: "Month summary" });
    const owed = within(summary).getByText("Owes Openow").closest("[data-tone]") as HTMLElement;
    expect(within(owed).getByText("₱764.00")).toBeTruthy();
    const overdue = within(summary).getByText("Bills overdue").closest("[data-tone]") as HTMLElement;
    expect(overdue.getAttribute("data-tone")).toBe("warning");
    expect(within(overdue).getByText("1")).toBeTruthy();
    const paid = within(summary).getByText("Bills paid").closest("[data-tone]") as HTMLElement;
    expect(within(paid).getByText("1")).toBeTruthy();
  });
});

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BillsScreen as AdminBillsScreen } from "@/features/admin/BillsScreen";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { BillScreen } from "../BillScreen";


vi.mock("next/navigation", () => ({ usePathname: () => "/merchant/bill" }));

const BILL = {
  id: 5,
  shop: 7,
  shop_name: "Lola's Kitchen",
  month: "2026-11-01",
  subscription: "299.00",
  delivered_orders: 3,
  fees: "15.00",
  total: "314.00",
  paid: "0.00",
  balance: "314.00",
  due_date: "2026-12-08",
  status: "open",
};

describe("BillScreen (M8)", () => {
  it("shows this month so far and past bills", async () => {
    server.use(
      http.get(`${API}/api/merchant/bills`, () =>
        HttpResponse.json({
          bills: [BILL],
          this_month: { month: "2026-12-01", subscription: "299.00", delivered_orders: 2, fees: "10.00" },
        }),
      ),
    );
    renderWithQuery(<BillScreen />);

    const now = await screen.findByRole("region", { name: "This month so far" });
    expect(within(now).getByText("2 delivered orders")).toBeTruthy();
    expect(within(now).getByText("₱10.00")).toBeTruthy();
    const past = screen.getByRole("region", { name: "Bills" });
    expect(within(past).getByText("November 2026")).toBeTruthy();
    expect(within(past).getByText(/Pay ₱314.00 by Dec 8/)).toBeTruthy();
  });
});

describe("Admin BillsScreen (A6)", () => {
  it("records a cash payment with the receipt", async () => {
    let body: unknown = null;
    server.use(
      http.get(`${API}/api/admin/bills`, () => HttpResponse.json([BILL])),
      http.get(`${API}/api/admin/bills/income`, () =>
        HttpResponse.json({
          month: "2026-11-01", so_far: false,
          rows: [{
            shop_id: 7, shop_name: "Lola's Kitchen", delivered_orders: 3, income: "300.00", discounts: "0.00",
            online_income: "0.00", cash_income: "300.00", fees_owed: "314.00", bill_id: 5, bill_status: "open",
            due_date: "2026-12-07",
          }],
          totals: { delivered_orders: 3, income: "300.00", discounts: "0.00", online_income: "0.00", cash_income: "300.00", fees_owed: "314.00" },
        }),
      ),
      http.post(`${API}/api/admin/bills/5/payments`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...BILL, status: "paid" }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<AdminBillsScreen />);

    const row = await screen.findByRole("row", { name: "Lola's Kitchen" });
    await user.click(within(row).getByRole("button", { name: "Record payment" }));
    const dialog = screen.getByRole("dialog", { name: "Payment for Lola's Kitchen" });
    await user.type(within(dialog).getByLabelText("Receipt number"), "OR-0001");
    await user.type(within(dialog).getByLabelText("Coordinator"), "Ana");
    await user.click(within(dialog).getByRole("button", { name: "Save payment" }));

    await vi.waitFor(() =>
      expect(body).toEqual({ amount: "314.00", receipt_number: "OR-0001", coordinator: "Ana" }),
    );
  });
});

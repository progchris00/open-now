import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RecordsScreen } from "../RecordsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/merchant/records" }));

const RECORDS = {
  from: "2026-11-25",
  to: "2026-12-01",
  status: "",
  count: 2,
  page: 1,
  pages: 1,
  totals: {
    orders: 2, delivered: 1, items_sold: 4, sales: "535.00",
    cash_received: "535.00", refunds: "0.00", return_fees: "0.00",
  },
  days: [
    { date: "2026-12-01", orders: 2, delivered: 1, items_sold: 4, sales: "535.00", cash_received: "535.00" },
  ],
  orders: [
    { id: 41, created_at: "2026-12-01T10:00:00+08:00", status: "delivered", customer_name: "Ana", items: 4, items_total: "535.00", discount: "0.00", total: "599.00" },
    { id: 40, created_at: "2026-12-01T09:00:00+08:00", status: "rejected", customer_name: "Ben", items: 4, items_total: "535.00", discount: "0.00", total: "599.00" },
  ],
  cash: [
    { id: 9, order: 41, type: "shop_payout", amount: "535.00", from_party: "rider", to_party: "shop", created_at: "2026-12-01T10:30:00+08:00" },
  ],
};

describe("Records (M5)", () => {
  it("shows the totals, orders and cash ledger, and filters by status", async () => {
    const asked: string[] = [];
    server.use(
      http.get(`${API}/api/merchant/records`, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("status") ?? "");
        return HttpResponse.json(RECORDS);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RecordsScreen />);

    const totals = await screen.findByRole("region", { name: "Totals" });
    expect(within(totals).getByText("Items sold")).toBeTruthy();
    expect(within(totals).getAllByText("₱535.00").length).toBeGreaterThan(0);
    expect(within(screen.getByRole("region", { name: "Orders" })).getByRole("cell", { name: "#41" })).toBeTruthy();
    expect(screen.getByText("Cash from rider")).toBeTruthy();

    await user.selectOptions(screen.getByLabelText("Status"), "delivered");

    await vi.waitFor(() => expect(asked).toContain("delivered"));
  });

  it("links the CSV download with the same filters", async () => {
    server.use(http.get(`${API}/api/merchant/records`, () => HttpResponse.json(RECORDS)));
    renderWithQuery(<RecordsScreen />);

    const link = await screen.findByRole("link", { name: "Download CSV" });
    const href = link.getAttribute("href") ?? "";
    expect(href).toContain("/api/merchant/records.csv?");
    expect(href).toContain("from=");
  });
});

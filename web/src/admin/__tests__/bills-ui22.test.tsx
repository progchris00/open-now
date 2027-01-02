import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { BillsDesk } from "../money/BillsDesk";

let search = "month=2026-11-01";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/bills",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const ROW = (id: number, name: string, status: string | null) => ({
  shop_id: id, shop_name: name, delivered_orders: 3, income: "900.00", discounts: "0.00", online_income: "400.00", cash_income: "500.00",
  fees_owed: "300.00", bill_id: status ? id : null, bill_status: status, due_date: status ? "2026-12-07" : null,
});

// The desk only offers recent months; pin "today" so the fixture month stays in range.
afterEach(() => vi.useRealTimers());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T04:00:00Z"));
  search = "month=2026-11-01";
  server.use(
    http.get(`${API}/api/admin/bills/income`, () =>
      HttpResponse.json({
        month: "2026-11-01",
        so_far: false,
        rows: [ROW(1, "Lola's Kitchen", "overdue"), ROW(2, "Kape Kalibo", "open"), ROW(3, "Aling Nena", "paid")],
        totals: {
          delivered_orders: 9, income: "2700.00", discounts: "0.00", online_income: "1200.00", cash_income: "1500.00", fees_owed: "900.00",
          billed: "900.00", collected: "300.00", still_open: "600.00", shops_billed: 3, overdue_count: 1, open_count: 1, paid_count: 1,
        },
      }),
    ),
    http.get(`${API}/api/admin/bills`, () => HttpResponse.json([])),
  );
});

describe("Monthly bills (UI22-2)", () => {
  it("tiles from the server's totals; Overdue amber", async () => {
    renderWithQuery(<BillsDesk />);
    const tiles = await screen.findByRole("group", { name: "November 2026 at a glance" });
    await within(tiles).findByText("₱900.00");
    expect(within(tiles).getByText("Billed").parentElement?.textContent).toContain("900");
    expect(within(tiles).getByText("Collected").parentElement?.textContent).toContain("300");
    expect(within(tiles).getByText("Overdue").closest("li")?.className).toContain("amber");
  });

  it("status is a Show list on the left with counts; month and search above the table", async () => {
    const user = userEvent.setup();
    renderWithQuery(<BillsDesk />);
    const rail = await screen.findByRole("region", { name: "Views" });
    await screen.findByRole("table");
    expect(within(rail).getByRole("radio", { name: /Overdue/ }).textContent).toContain("1");
    expect(within(rail).getByRole("radio", { name: /Paid/ }).textContent).toContain("1");
    expect(screen.queryByRole("tablist")).toBeNull();
    const bar = screen.getByRole("search", { name: "Search and filters" });
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26-2: filters open in a popup
    expect(screen.getByLabelText("Month")).toBeTruthy();
    expect(within(bar).getByRole("searchbox", { name: "Find a shop" })).toBeTruthy();
  });

  it("the income note sits under the tiles, before the table", async () => {
    renderWithQuery(<BillsDesk />);
    const note = await screen.findByText(/Income is the items total/);
    const table = await screen.findByRole("table");
    expect(note.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("search narrows the shops", async () => {
    // UI23-5: the page opens on Overdue when there are any; ask for all shops.
    search = "month=2026-11-01&bills=all";
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    renderWithQuery(<BillsDesk />);
    const table = await screen.findByRole("table");
    await user.type(screen.getByRole("searchbox", { name: "Find a shop" }), "kape");
    expect(within(table).queryByText("Lola's Kitchen")).toBeNull();
    expect(within(table).getByText("Kape Kalibo")).toBeTruthy();
  });
});

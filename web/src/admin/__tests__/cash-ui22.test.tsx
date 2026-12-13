import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CashDesk } from "../money/CashDesk";

let search = "";
const replace = vi.fn((url: string) => {
  search = url.split("?")[1] ?? "";
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/money",
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const PAY = (id: number, shop: string) => ({ id, shop_name: shop, total: "200.00", status: "new", payment_status: "disputed", problem: "not_received", payment_due_at: null, refund_due_at: null, created_at: "2026-12-13T02:00:00Z" });
let queries: string[] = [];

beforeEach(() => {
  search = "";
  queries = [];
  replace.mockClear();
  server.use(
    http.get(`${API}/api/admin/money/summary`, () =>
      HttpResponse.json({ cash_problems: 2, payments_to_check: 25, returns_waiting: 3, cash_with_riders: "1500.00", collected_today: "8200.00" }),
    ),
    http.get(`${API}/api/admin/cash-cases`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/money/payments`, ({ request }) => {
      queries.push(new URL(request.url).searchParams.get("q") ?? "");
      return HttpResponse.json({ results: [PAY(11, "Lola's Kitchen"), PAY(12, "Kape Kalibo")], next_page: 2, count: 25 });
    }),
  );
});

describe("Cash & payments (UI22-1)", () => {
  it("tiles show the true totals; Cash problems turns amber when there are any", async () => {
    renderWithQuery(<CashDesk />);
    const tiles = await screen.findByRole("group", { name: "Money at a glance" });
    expect(await within(tiles).findByText("25")).toBeTruthy();
    expect(within(tiles).getByText("Cash problems").closest("li")?.className).toContain("amber");
    expect(within(tiles).getByText(/1,500/)).toBeTruthy();
  });

  it("the lists are a Show list on the left with true counts (not the page length)", async () => {
    renderWithQuery(<CashDesk />);
    const rail = await screen.findByRole("complementary", { name: "Filters" });
    const payments = await within(rail).findByRole("radio", { name: /Online payments/ });
    expect(payments.textContent).toContain("25");
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("search above the list goes to the server", async () => {
    search = "tab=payments";
    const user = userEvent.setup();
    renderWithQuery(<CashDesk />);
    await user.type(await screen.findByRole("searchbox", { name: "Find an order or shop" }), "kape");
    await vi.waitFor(() => expect(queries).toContain("kape"));
  });

  it("a failed load never shows an all-clear", async () => {
    server.use(http.get(`${API}/api/admin/cash-cases`, () => HttpResponse.json({ detail: "boom" }, { status: 500 })));
    renderWithQuery(<CashDesk />);
    expect(await screen.findByText("Cash problems could not be loaded.")).toBeTruthy();
    expect(screen.queryByText(/No cash problems/)).toBeNull();
  });
});

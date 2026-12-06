import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CashPaymentsScreen } from "../CashPaymentsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/money", useSearchParams: () => new URLSearchParams() }));

const PAYMENT = {
  id: 41, shop_name: "Lola's Kitchen", total: "245.00", status: "new", payment_status: "disputed",
  problem: "not_received", payment_due_at: null, refund_due_at: null, created_at: "2026-12-06T02:00:00Z",
};

let totalsAsked: string[] = [];

beforeEach(() => {
  totalsAsked = [];
  server.use(
    http.get(`${API}/api/admin/cash-cases`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/money/payments`, ({ request }) => {
      const page = new URL(request.url).searchParams.get("page");
      return HttpResponse.json(
        page === "2"
          ? { results: [{ ...PAYMENT, id: 42, problem: "refund_due", refund_due_at: "2026-12-07T02:00:00Z" }], next_page: null }
          : { results: [PAYMENT], next_page: 2 },
      );
    }),
    http.get(`${API}/api/admin/money/returns`, () =>
      HttpResponse.json({
        results: [{ id: 7, shop_name: "Kape Tayo", items_total: "180.00", return_fee: "30.00", created_at: "2026-12-06T03:00:00Z" }],
        next_page: null,
      }),
    ),
    http.get(`${API}/api/admin/money/totals`, ({ request }) => {
      const date = new URL(request.url).searchParams.get("date") ?? "";
      totalsAsked.push(date);
      return HttpResponse.json({
        date, cash_collected: "1450.00", paid_to_shops: "1000.00", delivery_fees: "400.00",
        return_fees: "30.00", openow_fees: "50.00", delivered_orders: 10,
      });
    }),
  );
});

const openTab = (name: string) => userEvent.click(screen.getByRole("tab", { name }));

describe("CashPaymentsScreen (AD2)", () => {
  it("starts on cash problems", async () => {
    renderWithQuery(<CashPaymentsScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Cash & payments" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Cash problems" }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByText("No cash problems.")).toBeTruthy();
  });

  it("lists online payments with their problem, paged", async () => {
    renderWithQuery(<CashPaymentsScreen />);
    await openTab("Online payments");
    expect(await screen.findByText(/Order #41 · Lola's Kitchen/)).toBeTruthy();
    expect(screen.getByText("Shop says not received")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open order" }).getAttribute("href")).toBe("/admin/orders?id=41");
    await userEvent.click(screen.getByRole("button", { name: "Older" }));
    expect(await screen.findByText(/Order #42/)).toBeTruthy();
    expect(screen.getByText("Refund due")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Older" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("lists returns with the return fee", async () => {
    renderWithQuery(<CashPaymentsScreen />);
    await openTab("Returns");
    expect(await screen.findByText(/Order #7 · Kape Tayo/)).toBeTruthy();
    expect(screen.getByText(/Return fee ₱30.00/)).toBeTruthy();
  });

  it("shows the server's totals for a day", async () => {
    renderWithQuery(<CashPaymentsScreen />);
    await openTab("Day totals");
    const panel = screen.getByRole("tabpanel");
    expect(await within(panel).findByText("₱1,450.00")).toBeTruthy();
    expect(within(panel).getByText("10")).toBeTruthy();
    expect(within(panel).getByText(/report only/)).toBeTruthy();
    const day = screen.getByLabelText("Day");
    fireEvent.change(day, { target: { value: "2026-12-01" } });
    await vi.waitFor(() => expect(totalsAsked).toContain("2026-12-01"));
  });

  it("empty and error states", async () => {
    server.use(
      http.get(`${API}/api/admin/money/payments`, () => HttpResponse.json({ results: [], next_page: null })),
      http.get(`${API}/api/admin/money/returns`, () => HttpResponse.json({ detail: "x" }, { status: 500 })),
    );
    renderWithQuery(<CashPaymentsScreen />);
    await openTab("Online payments");
    expect(await screen.findByText("No online payment needs you.")).toBeTruthy();
    await openTab("Returns");
    expect(await screen.findByText("Returns could not be loaded.")).toBeTruthy();
  });
});

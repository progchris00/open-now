import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrdersScreen } from "../OrdersScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/orders" }));

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const ORDER = {
  id: 42, status: "ready", shop: 7, shop_name: "Lola's", rider: null, items: [],
  items_total: "100.00", delivery_fee: "40.00", service_fee: "5.00", discount: "0.00",
  total: "145.00", bill: "200.00", change: "55.00", customer_name: "Juan",
  customer_mobile: "+639171234567", barangay: "Mabini", street: "", landmark: "Gate",
  needs_dispatch: false, cash_issue: "", has_pickup_photo: false, created_at: "2026-11-30T10:00:00+08:00",
  history: [
    { status: "new", changed_at: "2026-11-30T10:00:00+08:00", reason: "" },
    { status: "ready", changed_at: "2026-11-30T10:20:00+08:00", reason: "" },
  ],
  cash: [{ type: "shop_payout", amount: "105.00", from_party: "rider", to_party: "shop", reason: "", created_at: "2026-11-30T10:30:00+08:00" }],
  offers: [{ rider: 3, result: "declined", sent_at: "2026-11-30T10:21:00+08:00", answered_at: "2026-11-30T10:22:00+08:00" }],
  audit: [],
};

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/dispatch`, () =>
      HttpResponse.json([
        { id: 51, status: "ready", shop_name: "Kusina", area: 1, barangay: "Poblacion", total: "320.00", needs_dispatch: true, created_at: minutesAgo(12) },
      ]),
    ),
    http.get(`${API}/api/admin/orders`, () =>
      HttpResponse.json([
        { id: 42, status: "ready", shop_name: "Lola's", total: "145.00", customer_mobile: "+639171234567", created_at: "2026-11-30T10:00:00+08:00" },
      ]),
    ),
    http.get(`${API}/api/admin/orders/42`, () => HttpResponse.json(ORDER)),
  );
});

describe("Orders and dispatch (UI3-4)", () => {
  it("has one page header and a Needs a rider section with how long each order waited", async () => {
    renderWithQuery(<OrdersScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Orders and dispatch" })).toBeTruthy();
    const needs = (await screen.findByRole("heading", { name: /Needs a rider/ })).closest("section")!;
    expect(within(needs).getByText("(1)")).toBeTruthy();
    const card = within(needs).getByText("Order #51").closest("article")!;
    expect(within(card).getByText("Waiting 12 min")).toBeTruthy();
  });

  it("asks you to pick an order until one is chosen", async () => {
    renderWithQuery(<OrdersScreen />);
    expect(await screen.findByText("Pick an order to see its timeline.")).toBeTruthy();
  });

  it("lists results with the status in words and shows the order's money and one timeline", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrdersScreen />);
    await user.type(screen.getByLabelText("Find an order"), "42");
    const result = await screen.findByRole("button", { name: /#42/ });
    expect(within(result).getByText("Ready for pickup")).toBeTruthy();
    await user.click(result);
    expect(result.getAttribute("aria-pressed")).toBe("true");

    const order = await screen.findByRole("region", { name: "Order #42" });
    const money = within(order).getByRole("group", { name: "Money" });
    expect(within(money).getByText("Total").nextElementSibling?.textContent).toBe("₱145.00");
    expect(within(money).getByText("Change").nextElementSibling?.textContent).toBe("₱55.00");

    const steps = within(within(order).getByRole("list", { name: "Timeline" })).getAllByRole("listitem");
    expect(steps.map((step) => step.getAttribute("data-kind"))).toEqual(["status", "status", "offer", "cash"]);
    expect(within(steps[2]).getByText(/Rider 3 declined/)).toBeTruthy();
    expect(within(steps[3]).getByText(/rider → shop/)).toBeTruthy();
  });

  it("opens the order from the link it was given", async () => {
    renderWithQuery(<OrdersScreen initialId={42} />);
    expect(await screen.findByRole("region", { name: "Order #42" })).toBeTruthy();
  });
});

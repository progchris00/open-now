import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderOrderDetail } from "../RiderOrderDetail";
import { RiderOrders } from "../RiderOrders";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/rider/orders",
  useRouter: () => ({ push: vi.fn(), replace }),
  useSearchParams: () => new URLSearchParams(),
}));

const row = (id: number, status: string, shop: string, payment = "cod") => ({
  id, status, created_at: "2026-12-18T04:00:00Z", shop_name: shop, pickup_barangay: "Poblacion", dropoff_barangay: "Mabini",
  fee: "40.00", payment_method: payment,
});
let queries: URLSearchParams[];

beforeEach(() => {
  queries = [];
  replace.mockReset();
  server.use(
    http.get(`${API}/api/rider/orders`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      queries.push(q);
      const all = [row(1, "delivered", "Lola's Kitchen"), row(2, "failed", "Kape Ni Juan", "online")];
      const rows = q.get("status") === "returned" ? all.filter((r) => r.status !== "delivered") : q.get("q") === "zzz" ? [] : all;
      return HttpResponse.json({ results: rows, next_before: null, totals: { orders: rows.length, fees: rows.length ? "40.00" : "0.00" } });
    }),
    http.get(`${API}/api/rider/orders/1`, () =>
      HttpResponse.json({
        ...row(1, "delivered", "Lola's Kitchen"),
        pickup_landmark: "Near the plaza", dropoff_landmark: "Blue gate", pickup_amount: "100.00", door_amount: "145.00", return_fee: "0.00",
        has_pickup_photo: false, has_delivery_photo: false,
        timeline: [
          { status: "ready", changed_at: "2026-12-18T03:40:00Z" },
          { status: "with_rider", changed_at: "2026-12-18T03:45:00Z" },
          { status: "delivered", changed_at: "2026-12-18T04:00:00Z" },
        ],
      }),
    ),
  );
});

describe("rider orders (UI39-4)", () => {
  it("lists orders with a summary, status pills and links to each", async () => {
    renderWithQuery(<RiderOrders />);
    expect(await screen.findByRole("heading", { level: 1, name: "Orders" })).toBeTruthy();
    // UI83: the total sits in the title row.
    expect(await screen.findByText("earned from 2 orders")).toBeTruthy();
    const lola = screen.getByRole("link", { name: /Lola's Kitchen/ });
    expect(lola.getAttribute("href")).toBe("/rider/orders/1");
    expect(within(lola).getByText("Delivered")).toBeTruthy();
    expect(within(screen.getByRole("link", { name: /Kape Ni Juan/ })).getByText("Returned")).toBeTruthy();
  });

  it("filters on the server and keeps them in the address", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderOrders />);
    await screen.findByText("earned from 2 orders");
    await user.click(screen.getByRole("radio", { name: "Returned" }));
    expect(await screen.findByText("earned from 1 order")).toBeTruthy();
    expect(queries.some((q) => q.get("status") === "returned")).toBe(true);
    expect(replace).toHaveBeenCalledWith(expect.stringContaining("status=returned"), { scroll: false });
  });

  it("says when nothing matches, with a way to clear filters", async () => {
    const user = userEvent.setup();
    renderWithQuery(<RiderOrders />);
    await screen.findByText("earned from 2 orders");
    await user.type(screen.getByRole("searchbox", { name: "Search shop or order number" }), "zzz");
    expect(await screen.findByText("No orders match these filters.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("earned from 2 orders")).toBeTruthy();
  });

  it("an order shows its timeline, money and a way to report a problem", async () => {
    renderWithQuery(<RiderOrderDetail id={1} />);
    expect(await screen.findByRole("heading", { level: 1, name: /Order #1/ })).toBeTruthy();
    const timeline = screen.getByRole("list", { name: "Timeline" });
    expect(within(timeline).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Your fee")).toBeTruthy();
    expect(screen.getByText("Blue gate")).toBeTruthy();
    expect(screen.queryByText(/Maria|Rizal/)).toBeNull();
    expect(screen.getByRole("link", { name: "Report a problem" })).toBeTruthy();
  });
});

import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderStatus } from "../OrderStatus";


function order(status: string, extra = {}) {
  return {
    id: 42, status, shop: { id: 1, name: "Lola's" },
    items: [
      { id: 1, name: "Chicken adobo", options: [], note: "", unit_price: "250.00", quantity: 1, line_total: "250.00" },
      { id: 2, name: "Garlic rice", options: [], note: "", unit_price: "95.00", quantity: 3, line_total: "285.00" },
    ],
    items_total: "535.00", delivery_fee: "59.00", service_fee: "5.00", discount: "0.00", total: "599.00",
    bill: "1000.00", change: "401.00", senior_pwd: false, needs_shop_call: false, unusual: false,
    confirmed_at: null, confirm_by: null, customer_name: "Juan", barangay: "Poblacion", street: "",
    landmark: "", delivery_note: "", created_at: "2026-11-30T10:00:00+08:00", can_cancel: false,
    rider: null, changes: [],
    history: [
      { status: "new", changed_at: "2026-11-30T10:00:00+08:00", reason: "" },
      { status: "delivered", changed_at: "2026-11-30T10:42:00+08:00", reason: "" },
    ],
    ...extra,
  };
}

function serve(body: ReturnType<typeof order>) {
  server.use(http.get(`${API}/api/orders/42`, () => HttpResponse.json(body)));
}

describe("PayAtDoor (S3-06.1)", () => {
  it("shows_amount_and_change", async () => {
    serve(order("with_rider", { rider: { name: "Pedro Penduko", mobile: "+639171234567" } }));
    renderWithQuery(<OrderStatus orderId={42} />);

    const card = await screen.findByRole("region", { name: "Pay at the door" });
    expect(within(card).getByText("₱599.00").className).toContain("text-5xl");
    expect(card.textContent).toContain("You pay with ₱1,000.00");
    expect(card.textContent).toContain("Your change: ₱401.00");
    // R0: the customer sees who is coming.
    expect(within(card).getByText(/Pedro Penduko is bringing your order/)).toBeTruthy();
    expect(within(card).getByRole("link", { name: "Call your rider" }).getAttribute("href")).toBe(
      "tel:+639171234567",
    );
  });

  it("delivered_record_lines", async () => {
    serve(order("delivered"));
    renderWithQuery(<OrderStatus orderId={42} />);

    const record = await screen.findByRole("region", { name: "Delivered" });
    const text = record.textContent ?? "";
    for (const line of [
      "1 × Chicken adobo", "₱250.00", "3 × Garlic rice", "₱285.00", "Delivery fee", "₱59.00",
      "Service fee", "₱5.00", "Total", "₱599.00", "Paid", "₱1,000.00", "Change", "₱401.00",
    ]) {
      expect(text).toContain(line);
    }
    expect(within(record).getByText(/Delivered .*10:42/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Order again" }).getAttribute("href")).toBe("/shops/1");
    expect(screen.getByRole("button", { name: "Report a problem" })).toBeTruthy();
  });
});

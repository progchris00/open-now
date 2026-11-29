import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrderStatus } from "../OrderStatus";


const ORDER = {
  id: 42, status: "accepted", shop: { id: 1, name: "Lola's" },
  items: [{ id: 71, name: "Garlic rice", options: [], note: "", unit_price: "95.00", quantity: 3, line_total: "285.00" }],
  items_total: "285.00", delivery_fee: "59.00", service_fee: "5.00", discount: "0.00", total: "349.00",
  bill: "500.00", change: "151.00", senior_pwd: false, needs_shop_call: false, unusual: false,
  confirmed_at: null, confirm_by: null, customer_name: "Juan", barangay: "Poblacion", street: "",
  landmark: "", delivery_note: "", created_at: new Date().toISOString(), can_cancel: true, history: [],
  changes: [
    { id: 5, item: 71, item_name: "Garlic rice", replacement: 72, replacement_name: "Java rice",
      replacement_price: "80.00", note: "Sorry!", status: "pending", created_at: new Date().toISOString() },
  ],
};

let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posts = [];
  server.use(
    http.get(`${API}/api/orders/42`, () => HttpResponse.json(ORDER)),
    http.post(`${API}/api/orders/42/changes/5/:answer`, async ({ request, params }) => {
      const text = await request.text();
      posts.push({ url: String(params.answer), body: text ? JSON.parse(text) : null });
      return HttpResponse.json({ ...ORDER, changes: [{ ...ORDER.changes[0], status: "approved" }] });
    }),
  );
});

describe("Customer approve banner (S3-03.3)", () => {
  it("shows the change and approves it", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrderStatus orderId={42} />);

    const banner = await screen.findByRole("region", { name: "The shop needs your answer" });
    expect(banner.textContent).toContain("Lola's is out of Garlic rice");
    expect(banner.textContent).toContain("Java rice (₱80.00 each)");
    expect(banner.textContent).toContain("Sorry!");
    await user.click(screen.getByRole("button", { name: "Yes, use Java rice" }));

    await vi.waitFor(() => expect(posts.map((p) => p.url)).toEqual(["approve"]));
  });

  it("declines and keeps the rest of the order", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrderStatus orderId={42} />);

    await user.click(await screen.findByRole("button", { name: "No, remove it" }));

    await vi.waitFor(() => expect(posts).toEqual([{ url: "decline", body: { cancel: false } }]));
  });

  it("can cancel the whole order for free", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrderStatus orderId={42} />);

    await user.click(await screen.findByRole("button", { name: "Cancel the order" }));

    await vi.waitFor(() => expect(posts).toEqual([{ url: "decline", body: { cancel: true } }]));
  });
});

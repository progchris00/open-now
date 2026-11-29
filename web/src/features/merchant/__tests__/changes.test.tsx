import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { OrdersBoard } from "../OrdersBoard";


vi.mock("next/navigation", () => ({ usePathname: () => "/merchant/orders" }));

function accepted(changes: unknown[] = []) {
  return {
    id: 7, status: "accepted",
    items: [
      { id: 70, name: "Chicken adobo", options: [], note: "", unit_price: "250.00", quantity: 1, line_total: "250.00" },
      { id: 71, name: "Garlic rice", options: [], note: "", unit_price: "95.00", quantity: 3, line_total: "285.00" },
    ],
    items_total: "535.00", delivery_fee: "59.00", service_fee: "5.00", discount: "0.00", total: "599.00",
    senior_pwd: false, needs_shop_call: false, unusual: false, confirmed_at: null,
    customer_name: "Juan", customer_mobile: "+639171234567", barangay: "Poblacion", street: "",
    landmark: "", delivery_note: "", created_at: new Date().toISOString(),
    accept_deadline: new Date(Date.now() + 4 * 60_000).toISOString(), history: [], changes,
  };
}

describe("Shop change screen (S3-03.2)", () => {
  it("marks an item unavailable with a replacement", async () => {
    let sent: unknown = null;
    server.use(
      http.get(`${API}/api/merchant/orders`, () => HttpResponse.json([accepted()])),
      http.get(`${API}/api/merchant/products`, () =>
        HttpResponse.json([
          { id: 70, name: "Chicken adobo", price: "250.00", available: true },
          { id: 72, name: "Java rice", price: "80.00", available: true },
          { id: 73, name: "Brown rice", price: "60.00", available: false },
        ]),
      ),
      http.post(`${API}/api/merchant/orders/7/changes`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: 1, status: "pending" }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<OrdersBoard />);

    await user.click(await screen.findByRole("button", { name: "An item ran out" }));
    const dialog = screen.getByRole("dialog", { name: "An item ran out" });
    await user.selectOptions(within(dialog).getByLabelText("Which item"), "71");
    const replacement = within(dialog).getByLabelText("Offer instead (optional)");
    expect(within(replacement).queryByRole("option", { name: /Brown rice/ })).toBeNull();
    await user.selectOptions(replacement, "72");
    await user.type(within(dialog).getByLabelText("Note for the customer (optional)"), "Sorry!");
    await user.click(within(dialog).getByRole("button", { name: "Send to the customer" }));

    await vi.waitFor(() => expect(sent).toEqual({ item: 71, replacement: 72, note: "Sorry!" }));
  });

  it("waits for the customer before preparing", async () => {
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([
          accepted([
            { id: 1, item: 71, item_name: "Garlic rice", replacement: 72, replacement_name: "Java rice",
              replacement_price: "80.00", note: "", status: "pending", created_at: new Date().toISOString() },
          ]),
        ]),
      ),
    );
    renderWithQuery(<OrdersBoard />);

    expect(await screen.findByText(/Waiting for the customer to answer: Garlic rice → Java rice/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Start preparing" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

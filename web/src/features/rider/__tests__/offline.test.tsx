import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderTask } from "../RiderTask";


vi.mock("next/navigation", () => ({ usePathname: () => "/rider/tasks" }));

const TASK = {
  id: 42, status: "ready", shop_name: "Lola's Kitchen", shop_street: "Rizal St.",
  shop_barangay: "Poblacion", shop_landmark: "Near the plaza", shop_lat: 11.7, shop_lng: 122.36,
  items: [], pickup_amount: "540.00", delivery_fee: "59.00", total: "599.00", bill: "1000.00",
  change: "401.00", senior_pwd: false, customer_name: "Juan", customer_mobile: "+639171234567",
  barangay: "Mabini", street: "12 Rizal St.", landmark: "Blue gate", delivery_note: "",
};

beforeEach(() => {
  localStorage.clear();
});

describe("Rider taps without signal (S4-03.1)", () => {
  it("saves the tap, shows 'Saved, will send' and sends it once back online", async () => {
    let signal = false;
    const keys: (string | null)[] = [];
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: TASK })),
      http.post(`${API}/api/rider/orders/42/pickup`, ({ request }) => {
        if (!signal) return HttpResponse.error();
        keys.push(request.headers.get("Idempotency-Key"));
        return HttpResponse.json({ id: 42, status: "ready" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderTask />);

    await user.click(await screen.findByRole("button", { name: "I paid the shop" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Yes, I paid" }));

    expect(await screen.findByText(/Saved, will send when you have signal: Paid the shop/)).toBeTruthy();
    expect(screen.getByText(/Paid. Waiting for the shop/)).toBeTruthy();

    signal = true;
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });

    await vi.waitFor(() => expect(keys).toHaveLength(1));
    expect(keys[0]).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByText(/Saved, will send/)).toBeNull());
  });
});

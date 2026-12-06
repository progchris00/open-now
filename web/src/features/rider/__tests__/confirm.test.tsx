import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderTask } from "../RiderTask";

function task(status: string, overrides = {}) {
  return {
    id: 42, status, shop_name: "Lola's Kitchen", shop_street: "1 Rizal", shop_barangay: "Poblacion",
    shop_landmark: "", shop_lat: 11.7, shop_lng: 122.36, items: [], pickup_amount: "540.00",
    door_amount: "599.00", payment_method: "cod", delivery_fee: "59.00", total: "599.00",
    bill: "1000.00", change: "401.00", senior_pwd: false, customer_name: "Juan",
    customer_mobile: "+639171234567", barangay: "Andagao", street: "12 Mabini", landmark: "Blue gate",
    delivery_note: "", drop_lat: 11.71, drop_lng: 122.37, has_pickup_photo: true, ...overrides,
  };
}

/** Q1: money and Delivered steps ask first; Cancel sends nothing. */
describe("Rider confirmations (Q1)", () => {
  it("I paid the shop shows the amount; cancel sends nothing", async () => {
    const sent: string[] = [];
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task("ready") })),
      http.post(`${API}/api/rider/orders/42/:step`, ({ params }) => {
        sent.push(String(params.step));
        return HttpResponse.json(task("ready"));
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderTask />);
    await user.click(await screen.findByRole("button", { name: "I paid the shop" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/₱540.00/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(sent).toEqual([]);
  });

  it("Collected shows the change", async () => {
    const sent: string[] = [];
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task("with_rider") })),
      http.post(`${API}/api/rider/orders/42/:step`, ({ params }) => {
        sent.push(String(params.step));
        return HttpResponse.json(task("with_rider"));
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderTask />);
    await user.click(await screen.findByRole("button", { name: "I collected ₱1,000.00" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/change ₱401.00/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(sent).toEqual([]);
    await user.click(screen.getByRole("button", { name: "I collected ₱1,000.00" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Yes, collected" }));
    await screen.findByRole("button", { name: "Mark Delivered" });
    expect(sent).toEqual(["collect"]);
  });
});

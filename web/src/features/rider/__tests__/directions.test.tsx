import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { directionsUrl, MAP_APP_KEY } from "@/lib/directions";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderRide } from "../ride/RiderRide";

function task(overrides = {}) {
  return {
    id: 42,
    status: "with_rider",
    shop_name: "Lola's Kitchen",
    shop_street: "1 Rizal",
    shop_barangay: "Poblacion",
    shop_landmark: "",
    shop_lat: 11.7,
    shop_lng: 122.36,
    items: [],
    pickup_amount: "540.00",
    door_amount: "599.00",
    payment_method: "cod",
    delivery_fee: "59.00",
    total: "599.00",
    bill: "1000.00",
    change: "401.00",
    senior_pwd: false,
    customer_name: "Juan",
    customer_mobile: "+639171234567",
    barangay: "Andagao",
    street: "12 Mabini",
    landmark: "Blue gate",
    delivery_note: "",
    drop_lat: 11.71,
    drop_lng: 122.37,
    has_pickup_photo: true,
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.removeItem(MAP_APP_KEY);
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

describe("Directions links (R4)", () => {
  it("builds the route link for each map app", () => {
    expect(directionsUrl("google", 11.71, 122.37)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=11.71,122.37",
    );
    expect(directionsUrl("waze", 11.71, 122.37)).toBe(
      "https://waze.com/ul?ll=11.71,122.37&navigate=yes",
    );
    expect(directionsUrl("apple", 11.71, 122.37)).toBe("maps://?daddr=11.71,122.37");
  });
});

describe("After the pickup photo (R4)", () => {
  it("moves to Go to the customer and focuses Start directions", async () => {
    let taken = false;
    server.use(
      http.get(`${API}/api/rider/task`, () =>
        HttpResponse.json({ order: task({ has_pickup_photo: taken }) }),
      ),
      http.post(`${API}/api/rider/orders/42/pickup-photo`, () => {
        taken = true;
        return HttpResponse.json({ has_pickup_photo: true });
      }),
    );
    localStorage.setItem(MAP_APP_KEY, "waze");
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    await user.upload(
      await screen.findByLabelText("Photo of the order"),
      new File(["jpeg"], "order.jpg", { type: "image/jpeg" }),
    );
    await user.click(screen.getByRole("button", { name: "Use this photo" }));

    expect(await screen.findByRole("heading", { name: "Go to the customer" })).toBeTruthy();
    const start = screen.getByRole("link", { name: "Start directions" });
    expect(start.getAttribute("href")).toBe("https://waze.com/ul?ll=11.71,122.37&navigate=yes");
    await vi.waitFor(() => expect(document.activeElement).toBe(start));
    expect(screen.getByRole("status").textContent).toBe(
      "Photo saved. Start directions to the customer.",
    );
  });

  it("offers every app when set to ask each time", async () => {
    server.use(http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task() })));
    renderWithQuery(<RiderRide />);
    expect(await screen.findByRole("link", { name: "Directions in Google Maps" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Directions in Waze" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Directions in Apple Maps" })).toBeTruthy();
  });

  it("without a pin, says so and puts Call the customer first", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () =>
        HttpResponse.json({ order: task({ drop_lat: null, drop_lng: null }) }),
      ),
    );
    renderWithQuery(<RiderRide />);
    expect(await screen.findByText("No map pin. Use the address and landmark.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Start directions|Directions in/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Call Juan" })).toBeTruthy();
  });
});

import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CountdownRing, RiderHome } from "../RiderHome";
import { currentStep, RiderTask, StepProgress, STEPS } from "../RiderTask";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider" }));

const ME = {
  id: 3, area: 1, area_name: "Kalibo", status: "approved", online: true, cash_on_hand: "1000.00",
  has_license: true, has_selfie: true, orientation_done: true, orientation_url: "https://example.org/video",
};
const EARNINGS = {
  today: { deliveries: 4, fees: "236.00", return_fees: "0.00" },
  week: { deliveries: 10, fees: "590.00", return_fees: "0.00" },
  month: { deliveries: 30, fees: "1770.00", return_fees: "0.00" },
  cash_on_hand: "1000.00",
  orders: [],
};
const OFFER = {
  id: 9, order_id: 42, shop_name: "Lola's Kitchen", pickup_barangay: "Poblacion", pickup_landmark: "",
  dropoff_barangay: "Mabini", cash_needed: "540.00", fee: "59.00",
  expires_at: new Date(Date.now() + 60_000).toISOString(),
};

beforeEach(() => {
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(ME)),
    http.get(`${API}/api/rider/earnings`, () => HttpResponse.json(EARNINGS)),
    http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
    http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: null })),
  );
});

describe("rider home (UI1)", () => {
  it("shows online state and today's deliveries and earnings", async () => {
    renderWithQuery(<RiderHome />);
    expect(await screen.findByText("You're online")).toBeTruthy();
    const today = (await screen.findByRole("heading", { name: "Today" })).closest("div")!;
    expect(within(today).getByText("4")).toBeTruthy();
    expect(within(today).getByText("₱236.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See earnings" }).getAttribute("href")).toBe("/rider/earnings");
  });

  it("a new offer fills the phone screen and vibrates once", async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    server.use(http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: OFFER })));
    renderWithQuery(<RiderHome />);
    const card = (await screen.findByText("New delivery")).closest("section")!;
    expect(card.className).toContain("fixed");
    expect(card.className).toContain("xl:static");
    expect(within(card).getByText("₱59.00")).toBeTruthy();
    expect(vibrate).toHaveBeenCalledOnce();
  });

  it("the countdown ring empties and turns red near the end", () => {
    const { container, rerender } = render(<CountdownRing left={60} total={120} />);
    const ring = () => container.querySelectorAll("circle")[1];
    const length = 2 * Math.PI * 26;
    expect(Number(ring().getAttribute("stroke-dashoffset"))).toBeCloseTo(length / 2);
    expect(ring().getAttribute("class")).toContain("stroke-brand");
    rerender(<CountdownRing left={10} total={120} />);
    expect(ring().getAttribute("class")).toContain("stroke-danger");
    expect(screen.getByText("10")).toBeTruthy();
  });
});

describe("delivery steps (UI1)", () => {
  it("knows the current step from the task", () => {
    expect(currentStep({ status: "ready", has_pickup_photo: false }, false)).toBe(0);
    expect(currentStep({ status: "ready", has_pickup_photo: false }, true)).toBe(1);
    expect(currentStep({ status: "with_rider", has_pickup_photo: false }, true)).toBe(2);
    expect(currentStep({ status: "with_rider", has_pickup_photo: true }, true)).toBe(3);
  });

  it("shows step N of 6 with the done ones marked", () => {
    render(<StepProgress current={2} />);
    expect(screen.getByText("Step 3 of 6: Pickup photo")).toBeTruthy();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(STEPS.length);
    expect(items[0].textContent).toContain("(done)");
    expect(items[2].getAttribute("aria-current")).toBe("step");
  });

  it("the task screen shows the steps, not for a failed delivery", async () => {
    const task = {
      id: 42, status: "with_rider", shop_name: "Lola's Kitchen", shop_street: "Rizal St.", shop_barangay: "Poblacion",
      shop_landmark: "", shop_lat: 11.7, shop_lng: 122.36, items: [], pickup_amount: "540.00", door_amount: "599.00",
      delivery_fee: "59.00", total: "599.00", bill: "1000.00", change: "401.00", senior_pwd: false,
      customer_name: "Juan", customer_mobile: "+639171234567", barangay: "Mabini", street: "", landmark: "",
      delivery_note: "", drop_lat: null, drop_lng: null, has_pickup_photo: true,
    };
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task })),
      http.get(`${API}/api/rider/orders/42/route`, () =>
        HttpResponse.json({ enabled: false, available: false, line: [], distance_km: "0.0", minutes: null, reason: "off" }),
      ),
    );
    renderWithQuery(<RiderTask />);
    expect(await screen.findByText("Step 4 of 6: Go to the customer")).toBeTruthy();
  });
});

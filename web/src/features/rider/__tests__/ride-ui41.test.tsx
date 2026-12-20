import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderRide } from "../ride/RiderRide";
import { currentStep, StepHeader, STEPS } from "../ride/steps";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const ME = {
  id: 3, area: 1, area_name: "Kalibo", name: "Pedro Santos", status: "approved", online: true, cash_on_hand: "1000.00", cash_alert: "3000.00",
  has_license: true, has_selfie: true, orientation_done: true, orientation_url: "",
};
const EARNINGS = {
  today: { deliveries: 4, fees: "236.00", return_fees: "0.00" },
  week: { deliveries: 10, fees: "590.00", return_fees: "0.00" },
  month: { deliveries: 30, fees: "1770.00", return_fees: "0.00" },
  cash_on_hand: "1000.00",
  orders: [],
};
const TASK = {
  id: 42, status: "ready", shop_name: "Lola's Kitchen", shop_street: "Rizal St.", shop_barangay: "Poblacion", shop_landmark: "Near the plaza",
  shop_lat: 11.7, shop_lng: 122.36, items: [], pickup_amount: "540.00", door_amount: "599.00", delivery_fee: "59.00", total: "599.00",
  bill: "1000.00", change: "401.00", senior_pwd: false, customer_name: "Juan", customer_mobile: "+639171234567", barangay: "Mabini",
  street: "12 Rizal St.", landmark: "Blue gate", delivery_note: "", drop_lat: null, drop_lng: null, has_pickup_photo: true, payment_method: "cod",
};

let me = ME;
let earnings = EARNINGS;
let order: typeof TASK | null = null;
let posts: { url: string; body: unknown }[] = [];
const swipe = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
  const control = await screen.findByRole("button", { name });
  await user.click(control);
  await user.click(control);
};

beforeEach(() => {
  me = ME;
  earnings = EARNINGS;
  order = null;
  posts = [];
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(me)),
    http.get(`${API}/api/rider/earnings`, () => HttpResponse.json(earnings)),
    http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order })),
    http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: null })),
    http.get(`${API}/api/rider/orders/42/route`, () =>
      HttpResponse.json({ enabled: false, available: false, line: [], distance_km: "0.0", minutes: null, reason: "off" }),
    ),
    http.post(`${API}/api/rider/*`, async ({ request }) => {
      const json = request.headers.get("content-type")?.includes("json");
      const text = json ? await request.text() : "";
      posts.push({ url: new URL(request.url).pathname, body: text ? JSON.parse(text) : null });
      return HttpResponse.json({ ...ME, online: true });
    }),
  );
});

describe("Ride: offline and waiting (UI41-2)", () => {
  it("offline: one job, go online with the cash you have", async () => {
    me = { ...ME, online: false };
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    expect(await screen.findByRole("heading", { level: 1, name: "You're offline" })).toBeTruthy();
    await user.type(screen.getByLabelText("Cash you have now"), "1000");
    const dock = screen.getByRole("region", { name: "Next action" });
    await user.click(within(dock).getByRole("button", { name: "Go online" }));
    await vi.waitFor(() => expect(posts).toContainEqual({ url: "/api/rider/online", body: { cash_on_hand: "1000.00" } }));
  });

  it("online: looking for orders, today's figures, and Go offline in the dock", async () => {
    renderWithQuery(<RiderRide />);
    expect(await screen.findByRole("heading", { level: 1, name: "Looking for orders near you" })).toBeTruthy();
    expect(screen.getByText(/^Good (morning|afternoon|evening), Pedro$/)).toBeTruthy();
    const today = screen.getByRole("region", { name: "Today" });
    expect(await within(today).findByText("₱236.00")).toBeTruthy();
    expect(within(today).getByText("4")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Next action" })).getByRole("button", { name: "Go offline" })).toBeTruthy();
  });

  it("cash at or over the alert is amber with Settle soon", async () => {
    earnings = { ...EARNINGS, cash_on_hand: "3500.00" };
    renderWithQuery(<RiderRide />);
    const today = await screen.findByRole("region", { name: "Today" });
    expect(await within(today).findByText("Settle soon")).toBeTruthy();
    expect(within(today).getByText("₱3,500.00").className).toContain("text-sodium-ink");
  });
});

describe("Ride: a delivery, one step at a time (UI41-2)", () => {
  it("knows the step from the task", () => {
    expect(STEPS).toHaveLength(5);
    expect(currentStep({ status: "ready", has_pickup_photo: false }, { paid: false, collected: false })).toBe(0);
    expect(currentStep({ status: "ready", has_pickup_photo: false }, { paid: true, collected: false })).toBe(1);
    expect(currentStep({ status: "with_rider", has_pickup_photo: false }, { paid: true, collected: false })).toBe(2);
    expect(currentStep({ status: "with_rider", has_pickup_photo: true }, { paid: true, collected: false })).toBe(3);
    expect(currentStep({ status: "with_rider", has_pickup_photo: true }, { paid: true, collected: true })).toBe(4);
  });

  it("the step header says where you are and what's next", () => {
    render(<StepHeader current={2} />);
    expect(screen.getByText("Step 3 of 5")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Take a photo of the order" })).toBeTruthy();
    expect(screen.getByText("Next: Go to the customer")).toBeTruthy();
    const items = within(screen.getByRole("list", { name: "Delivery steps" })).getAllByRole("listitem");
    expect(items[0].textContent).toContain("(done)");
    expect(items[2].getAttribute("aria-current")).toBe("step");
  });

  it("step 1: the shop, the amount in amber, and a swipe to record the payment", async () => {
    order = TASK;
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    expect(await screen.findByRole("heading", { level: 1, name: "Go to the shop" })).toBeTruthy();
    expect(screen.getByText("Lola's Kitchen")).toBeTruthy();
    expect(screen.getByText(/Show Order #42/)).toBeTruthy();
    expect(screen.getByText("₱540.00", { selector: ".text-sodium-ink" })).toBeTruthy();
    await swipe(user, /^Paid the shop ₱540.00/);
    await vi.waitFor(() => expect(posts.map((p) => p.url)).toContain("/api/rider/orders/42/pickup"));
    expect(await screen.findByText(/Paid. Waiting for the shop/)).toBeTruthy();
  });

  it("one press alone never records a payment", async () => {
    order = TASK;
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    await user.click(await screen.findByRole("button", { name: /^Paid the shop/ }));
    expect(screen.getByText("Press again to confirm")).toBeTruthy();
    expect(posts).toEqual([]);
  });

  it("an online-paid order asks for no money at the shop", async () => {
    order = { ...TASK, payment_method: "online", pickup_amount: "0.00", door_amount: "59.00" };
    renderWithQuery(<RiderRide />);
    expect(await screen.findByText("Paid online. You pay the shop nothing.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^I'm at the shop/ })).toBeTruthy();
  });

  it("step 4: collect with the change worked out, then the door photo, then Mark delivered", async () => {
    order = { ...TASK, status: "with_rider", delivery_photo_required: true, has_delivery_photo: false } as typeof TASK;
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    expect(await screen.findByRole("heading", { level: 1, name: "Go to the customer" })).toBeTruthy();
    const money = screen.getByRole("region", { name: "Money at the door" });
    expect(within(money).getByText("₱599.00")).toBeTruthy();
    expect(within(money).getByText("₱1,000.00")).toBeTruthy();
    expect(within(money).getByText("₱401.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call Juan" }).getAttribute("href")).toBe("tel:+639171234567");
    await swipe(user, /^Collected ₱1,000.00/);
    expect(await screen.findByRole("heading", { level: 1, name: "Finish the delivery" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Mark delivered/ })).toBeNull();
    await user.upload(screen.getByLabelText("Photo at the door"), new File(["x"], "door.png", { type: "image/png" }));
    await user.click(screen.getByRole("button", { name: "Use this photo" }));
    await swipe(user, /^Mark delivered/);
    await vi.waitFor(() =>
      expect(posts.map((p) => p.url)).toEqual(["/api/rider/orders/42/collect", "/api/rider/orders/42/delivery-photo", "/api/rider/orders/42/delivered"]),
    );
    expect(posts[0].body).toEqual({ amount_received: "1000.00" });
  });

  it("a different amount changes what the swipe records", async () => {
    order = { ...TASK, status: "with_rider" };
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    await user.click(await screen.findByRole("button", { name: "The customer paid a different amount" }));
    await user.type(screen.getByLabelText("Amount received"), "600");
    await swipe(user, /^Collected ₱600.00/);
    await vi.waitFor(() => expect(posts[0]).toEqual({ url: "/api/rider/orders/42/collect", body: { amount_received: "600.00" } }));
  });

  it("after Delivered, says so with what you earned", async () => {
    order = { ...TASK, status: "with_rider" };
    const user = userEvent.setup();
    server.use(
      http.post(`${API}/api/rider/orders/42/delivered`, () => {
        order = null;
        return HttpResponse.json({ id: 42, status: "delivered" });
      }),
    );
    renderWithQuery(<RiderRide />);
    await swipe(user, /^Collected/);
    await swipe(user, /^Mark delivered/);
    expect(await screen.findByText("Delivered. You earned ₱59.00.")).toBeTruthy();
    expect(await screen.findByRole("heading", { level: 1, name: "Looking for orders near you" })).toBeTruthy();
  });

  it("the desktop summary lists this order's money", async () => {
    order = TASK;
    renderWithQuery(<RiderRide />);
    const summary = await screen.findByRole("region", { name: "This order" });
    expect(within(summary).getByText("₱59.00")).toBeTruthy();
    expect(within(summary).getByRole("link", { name: "Need help?" }).getAttribute("href")).toBe("/rider/support");
  });
});

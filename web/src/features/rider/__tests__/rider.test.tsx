import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { RiderGate } from "../RiderGate";
import { OfferTakeover } from "../kit/OfferTakeover";
import { RiderRide } from "../ride/RiderRide";


vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const swipe = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
  const control = await screen.findByRole("button", { name });
  await user.click(control);
  await user.click(control);
};


const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", paused: false, pause_reason: "", lat: 11.7, lng: 122.36 },
];

function rider(overrides = {}) {
  return {
    id: 3,
    area: 1,
    area_name: "Kalibo",
    status: "approved",
    online: false,
    cash_on_hand: "0.00",
    has_license: true,
    has_selfie: true,
    orientation_done: true,
    orientation_url: "https://example.org/video",
    ...overrides,
  };
}

function task(status: string, overrides = {}) {
  return {
    id: 42,
    status,
    shop_name: "Lola's Kitchen",
    shop_street: "Rizal St.",
    shop_barangay: "Poblacion",
    shop_landmark: "Near the plaza",
    shop_lat: 11.7,
    shop_lng: 122.36,
    items: [],
    pickup_amount: "540.00",
    delivery_fee: "59.00",
    total: "599.00",
    bill: "1000.00",
    change: "401.00",
    senior_pwd: false,
    customer_name: "Juan",
    customer_mobile: "+639171234567",
    barangay: "Mabini",
    street: "12 Rizal St.",
    landmark: "Blue gate",
    delivery_note: "",
    has_pickup_photo: true,
    ...overrides,
  };
}

let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posts = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.post(`${API}/api/rider/*`, async ({ request }) => {
      const text = await request.text();
      posts.push({ url: new URL(request.url).pathname, body: text ? JSON.parse(text) : null });
      return HttpResponse.json(rider({ online: true, cash_on_hand: "1000.00" }));
    }),
  );
});

describe("RiderGate (R1)", () => {
  it("lets a signed-in customer sign up for an area", async () => {
    server.use(
      http.get(`${API}/api/rider/me`, () => HttpResponse.json({}, { status: 403 })),
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);

    await screen.findByRole("option", { name: "Kalibo" });
    await user.selectOptions(screen.getByLabelText("Town you will deliver in"), "1");
    // R0: customers see the rider's name, so sign-up asks for it.
    await user.type(screen.getByLabelText("Your full name"), "Pedro Penduko");
    await user.click(screen.getByRole("button", { name: "Sign up as a rider" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({
        url: "/api/rider/signup",
        body: { area: 1, name: "Pedro Penduko" },
      }),
    );
  });

  it("R1b/R1c: a waiting rider sees the checklist", async () => {
    server.use(
      http.get(`${API}/api/rider/me`, () =>
        HttpResponse.json(
          rider({ status: "pending", has_selfie: false, orientation_done: false }),
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderGate>{() => <p>Home</p>}</RiderGate>);

    expect(await screen.findByText(/Waiting for approval/)).toBeTruthy();
    expect(screen.getByText("Driver's license received.")).toBeTruthy();
    // UI78: "Your documents" below also names the selfie row; this is the upload step.
    expect(screen.getByLabelText("Selfie", { selector: "input" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Watch the orientation video" }).getAttribute("href")).toBe(
      "https://example.org/video",
    );
    await user.click(screen.getByRole("button", { name: "I watched the video" }));
    await vi.waitFor(() =>
      expect(posts.map((p) => p.url)).toContain("/api/rider/orientation"),
    );
    expect(screen.queryByText("Home")).toBeNull();
  });
});

describe("RiderHome (R2, R3)", () => {
  it("R2: goes online with the cash on hand", async () => {
    server.use(
      http.get(`${API}/api/rider/me`, () => HttpResponse.json(rider())),
      http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: null })),
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);

    await user.type(await screen.findByLabelText("Cash you have now"), "1000");
    await user.click(screen.getByRole("button", { name: "Go online" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({
        url: "/api/rider/online",
        body: { cash_on_hand: "1000.00" },
      }),
    );
  });

  it("R3: shows an offer with the cash needed and the fee, and accepts it", async () => {
    server.use(
      http.get(`${API}/api/rider/me`, () =>
        HttpResponse.json(rider({ online: true, cash_on_hand: "1000.00" })),
      ),
      http.get(`${API}/api/rider/offer`, () =>
        HttpResponse.json({
          offer: {
            id: 9,
            order_id: 42,
            shop_name: "Lola's Kitchen",
            pickup_barangay: "Poblacion",
            pickup_landmark: "Near the plaza",
            dropoff_barangay: "Mabini",
            cash_needed: "540.00",
            fee: "59.00",
            expires_at: new Date(Date.now() + 120_000).toISOString(),
          },
        }),
      ),
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
    );
    const user = userEvent.setup();
    renderWithQuery(<OfferTakeover />);

    const card = await screen.findByRole("dialog", { name: "New delivery" });
    expect(within(card).getByText("₱540.00")).toBeTruthy();
    expect(within(card).getByText("₱59.00")).toBeTruthy();
    expect(within(card).getByText(/left to accept/)).toBeTruthy();
    // UI84-4: a touch must be held; a keyboard press accepts at once.
    within(card).getByRole("button", { name: "Hold to accept" }).focus();
    await user.keyboard("{Enter}");

    await vi.waitFor(() =>
      expect(posts.map((p) => p.url)).toContain("/api/rider/offers/9/accept"),
    );
  });
});

describe("RiderTask (R4-R6)", () => {
  it("R4: pays the shop the amount shown", async () => {
    server.use(http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task("ready") })));
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);

    expect(await screen.findByText("₱540.00", { selector: ".text-sodium-ink" })).toBeTruthy();
    expect(screen.getByText(/Show Order #42/)).toBeTruthy();
    await swipe(user, /^Paid the shop ₱540.00/);

    await vi.waitFor(() =>
      expect(posts.map((p) => p.url)).toContain("/api/rider/orders/42/pickup"),
    );
  });

  it("R5: collects the cash with the change to give, then marks Delivered", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task("with_rider") })),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);

    const money = await screen.findByRole("region", { name: "Money at the door" });
    expect(within(money).getByText("₱599.00")).toBeTruthy();
    expect(within(money).getByText("₱401.00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call Juan" }).getAttribute("href")).toBe(
      "tel:+639171234567",
    );
    await swipe(user, /^Collected ₱1,000.00/);
    await swipe(user, /^Mark delivered/);

    await vi.waitFor(() =>
      expect(posts.map((p) => p.url)).toEqual([
        "/api/rider/orders/42/collect",
        "/api/rider/orders/42/delivered",
      ]),
    );
    expect(posts[0].body).toEqual({ amount_received: "1000.00" });
  });

  it("UI11-3: when asked, a delivery photo comes before Mark Delivered", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () =>
        HttpResponse.json({ order: { ...task("with_rider"), delivery_photo_required: true, has_delivery_photo: false } }),
      ),
      http.post(`${API}/api/rider/orders/42/delivery-photo`, () => {
        posts.push({ url: "/api/rider/orders/42/delivery-photo", body: null });
        return HttpResponse.json({ has_delivery_photo: true });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);
    await swipe(user, /^Collected ₱1,000.00/);
    expect(await screen.findByText("Photograph the package at the door, not the customer.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Mark delivered/ })).toBeNull();
    await user.upload(screen.getByLabelText("Photo at the door"), new File(["x"], "door.png", { type: "image/png" }));
    await user.click(screen.getByRole("button", { name: "Use this photo" }));
    expect(await screen.findByRole("button", { name: /^Mark delivered/ })).toBeTruthy();
    expect(posts.map((p) => p.url)).toContain("/api/rider/orders/42/delivery-photo");
  });

  it("shows when there is no task", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: null })),
      http.get(`${API}/api/rider/me`, () => HttpResponse.json(rider({ online: true }))),
      http.get(`${API}/api/rider/offer`, () => HttpResponse.json({ offer: null })),
    );
    renderWithQuery(<RiderRide />);

    expect(await screen.findByRole("heading", { name: "Looking for orders near you" })).toBeTruthy();
  });
});

describe("Something went wrong (R7)", () => {
  it("R7a: fails the delivery with the calls and the wait", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task("with_rider") })),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);

    await user.click(await screen.findByRole("button", { name: "Something went wrong" }));
    await user.selectOptions(screen.getByLabelText("What happened"), "unreachable");
    await user.clear(screen.getByLabelText("Calls made"));
    await user.type(screen.getByLabelText("Calls made"), "2");
    await user.clear(screen.getByLabelText("Minutes waited"));
    await user.type(screen.getByLabelText("Minutes waited"), "10");
    await user.click(screen.getByRole("button", { name: "Bring the order back" }));

    await vi.waitFor(() =>
      expect(posts).toContainEqual({
        url: "/api/rider/orders/42/fail",
        body: { reason: "unreachable", calls: 2, waited_minutes: 10 },
      }),
    );
  });

  it("R7b: a failed order goes back to the shop", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () => HttpResponse.json({ order: task("failed") })),
    );
    renderWithQuery(<RiderRide />);

    expect(await screen.findByText(/Return to the shop/)).toBeTruthy();
    expect(screen.getByText(/refunds you ₱540.00 plus the return fee/)).toBeTruthy();
  });
});


describe("Task map (R1)", () => {
  it("shows the map with the pins on the task", async () => {
    server.use(
      http.get(`${API}/api/rider/task`, () =>
        HttpResponse.json({ order: task("with_rider", { drop_lat: 11.71, drop_lng: 122.37 }) }),
      ),
    );
    renderWithQuery(<RiderRide />);

    expect(await screen.findByRole("region", { name: "Task map" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Directions in Google Maps" })).toBeTruthy();
  });
});


describe("Proof-of-pickup photo (R2)", () => {
  function photo() {
    return new File(["jpeg"], "order.jpg", { type: "image/jpeg" });
  }

  it("previews, retakes, uploads, then shows the collect screen", async () => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    let taken = false;
    server.use(
      http.get(`${API}/api/rider/task`, () =>
        HttpResponse.json({ order: task("with_rider", { has_pickup_photo: taken }) }),
      ),
      http.post(`${API}/api/rider/orders/42/pickup-photo`, () => {
        taken = true;
        return HttpResponse.json({ has_pickup_photo: true });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);

    expect(await screen.findByRole("heading", { name: "Take a photo of the order" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Collected ₱1,000.00/ })).toBeNull();
    const input = screen.getByLabelText("Photo of the order");
    expect(input.getAttribute("capture")).toBe("environment");

    await user.upload(input, photo());
    expect(screen.getByRole("img", { name: "Pickup photo preview" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retake" }));
    expect(screen.queryByRole("img", { name: "Pickup photo preview" })).toBeNull();

    await user.upload(screen.getByLabelText("Photo of the order"), photo());
    await user.click(screen.getByRole("button", { name: "Use this photo" }));

    expect(await screen.findByRole("button", { name: /^Collected ₱1,000.00/ })).toBeTruthy();
  });

  it("says when the photo could not be sent", async () => {
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    server.use(
      http.get(`${API}/api/rider/task`, () =>
        HttpResponse.json({ order: task("with_rider", { has_pickup_photo: false }) }),
      ),
      http.post(`${API}/api/rider/orders/42/pickup-photo`, () =>
        HttpResponse.json({ code: "photo_too_large", detail: "The photo is too large." }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<RiderRide />);

    await user.upload(await screen.findByLabelText("Photo of the order"), photo());
    await user.click(screen.getByRole("button", { name: "Use this photo" }));

    expect(await screen.findByText("The photo is too large.")).toBeTruthy();
  });
});

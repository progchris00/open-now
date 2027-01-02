import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { pickPlace } from "@/test/places";
import { renderWithQuery } from "@/test/render";

import { CheckInCard } from "../CheckInCard";
import { HoursForm } from "../HoursForm";
import { MerchantGate } from "../MerchantGate";
import { ProductsScreen } from "../ProductsScreen";

// One navigation mock (two made the winner unpredictable, so `push` was sometimes never the one called).
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/merchant",
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", paused: false, pause_reason: "", lat: 11.7, lng: 122.36 },
];
const CATEGORIES = [{ id: 1, slug: "food", name: "Food", kind: "delivery" }];
const SHOP = {
  id: 7,
  name: "Lola's Kitchen",
  category: "food",
  area: 1,
  barangay: "Poblacion",
  street: "Rizal St.",
  landmark: "Beside the chapel",
  description: "",
  status: "approved",
  uses_own_rider: false,
  has_id_photo: true,
  approval_target_days: 1,
};

let signUps: Record<string, unknown>[] = [];

/** Today's check-in as the API returns it (M1 adds the window). */
function checkIn(overrides: Record<string, unknown> = {}) {
  return {
    date: "2026-11-30", answer: null, opens: null, closes: null, reason: "", message: "",
    usual_opens: "08:00", usual_closes: "17:00", usual_closed: false,
    window_opens_at: "2026-11-30T07:00:00+08:00", must_answer: false, ...overrides,
  };
}

beforeEach(() => {
  signUps = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/categories`, () => HttpResponse.json(CATEGORIES)),
  );
});

describe("MerchantGate (M1)", () => {
  it("asks people who are not signed in to sign in, right here (UI87-3: the shop sign-in)", async () => {
    server.use(
      http.get(`${API}/api/merchant/shop`, () => HttpResponse.json({}, { status: 403 })),
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({}, { status: 403 })),
    );
    renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);

    expect(await screen.findByRole("heading", { level: 1, name: "Continue to your shop" })).toBeTruthy();
    expect(screen.getAllByText("Run your shop on Openow.").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Mobile number")).toBeTruthy();
  });

  it("M1a/M1b: a signed-in customer signs up a shop at the area center", async () => {
    let shop: object | null = null;
    server.use(
      http.get(`${API}/api/merchant/shop`, () =>
        shop ? HttpResponse.json(shop) : HttpResponse.json({}, { status: 403 }),
      ),
      http.get(`${API}/api/auth/me`, () =>
        HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" }),
      ),
      http.post(`${API}/api/merchant/shop`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        signUps.push(body);
        shop = { ...SHOP, status: "pending", has_id_photo: false };
        return HttpResponse.json(shop, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);

    await user.type(await screen.findByLabelText("Shop name"), "Lola's Kitchen");
    await user.selectOptions(screen.getByLabelText("Category"), "food");
    await user.selectOptions(screen.getByLabelText("Town"), "1");
    await pickPlace(user, "Poblacion");
    await user.type(screen.getByLabelText("Street"), "Rizal St.");
    await user.type(screen.getByLabelText("Landmark"), "Beside the chapel");
    await user.click(screen.getByRole("button", { name: "Sign up my shop" }));

    expect(await screen.findByText(/Waiting for approval/)).toBeTruthy();
    expect(signUps[0]).toMatchObject({
      name: "Lola's Kitchen",
      category: "food",
      area: 1,
      lat: 11.7,
      lng: 122.36,
    });
    expect(screen.getByText(/Approved within 1 day/)).toBeTruthy();
    expect(screen.getByLabelText("Photo of a valid ID")).toBeTruthy();
  });

  it("M1c: a pending shop with its ID waits for approval", async () => {
    server.use(
      http.get(`${API}/api/merchant/shop`, () =>
        HttpResponse.json({ ...SHOP, status: "pending", has_id_photo: true }),
      ),
    );
    renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);

    expect(await screen.findByText(/Waiting for approval/)).toBeTruthy();
    expect(screen.getByText("ID photo received.")).toBeTruthy();
    expect(screen.queryByText("Board")).toBeNull();
  });

  it("an approved shop sees its pages", async () => {
    server.use(
      http.get(`${API}/api/merchant/shop`, () => HttpResponse.json(SHOP)),
      http.get(`${API}/api/merchant/checkin`, () => HttpResponse.json(checkIn({ answer: "usual" }))),
    );
    renderWithQuery(<MerchantGate>{(shop) => <p>Board of {shop.name}</p>}</MerchantGate>);

    expect(await screen.findByText("Board of Lola's Kitchen")).toBeTruthy();
  });
});

describe("ProductsScreen (M2a/M2b)", () => {
  it("lists products and adds one with an option", async () => {
    const created: Record<string, unknown>[] = [];
    let products = [
      {
        id: 10,
        name: "Chicken adobo",
        price: "250.00",
        section: "Mains",
        description: "",
        photo_url: "",
        available: true,
        discount_eligible: false,
        options: [],
      },
    ];
    server.use(
      http.get(`${API}/api/merchant/products`, () => HttpResponse.json(products)),
      http.post(`${API}/api/merchant/products`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        created.push(body);
        products = [...products, { ...products[0], id: 11, name: String(body.name) }];
        return HttpResponse.json(products[1], { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ProductsScreen />);

    expect(await screen.findByText("Chicken adobo")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add product" }));
    const form = screen.getByRole("dialog", { name: "Add product" });
    await user.type(within(form).getByLabelText("Name"), "Halo-halo");
    await user.type(within(form).getByLabelText("Price"), "95");
    await user.click(within(form).getByRole("button", { name: "Add option" }));
    await user.type(within(form).getByLabelText("Option 1 name"), "Extra ube");
    await user.type(within(form).getByLabelText("Option 1 price change"), "15");
    await user.click(within(form).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Halo-halo")).toBeTruthy();
    expect(created[0]).toMatchObject({
      name: "Halo-halo",
      price: "95.00",
      options: [{ name: "Extra ube", price_change: "15.00" }],
    });
  });

  it("marks a product sold out", async () => {
    const patches: unknown[] = [];
    server.use(
      http.get(`${API}/api/merchant/products`, () =>
        HttpResponse.json([
          { id: 10, name: "Adobo", price: "250.00", section: "", description: "", photo_url: "", available: true, discount_eligible: false, options: [] },
        ]),
      ),
      http.patch(`${API}/api/merchant/products/10`, async ({ request }) => {
        patches.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<ProductsScreen />);

    await user.click(await screen.findByRole("checkbox", { name: "Adobo available" }));
    await vi.waitFor(() => expect(patches).toEqual([{ available: false }]));
  });
});

describe("HoursForm (M2c)", () => {
  it("saves the week (the own-rider setting moved to Settings in M8)", async () => {
    let saved: Record<string, unknown> | null = null;
    server.use(
      http.get(`${API}/api/merchant/hours`, () =>
        HttpResponse.json({
          days: Array.from({ length: 7 }, (_, day) => ({ day, opens: "08:00", closes: "17:00", closed: false })),
          uses_own_rider: false,
        }),
      ),
      http.put(`${API}/api/merchant/hours`, async ({ request }) => {
        saved = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(saved);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<HoursForm />);

    await user.click(await screen.findByRole("checkbox", { name: "Closed on Sunday" }));
    await user.click(screen.getByRole("button", { name: "Save hours" }));

    await vi.waitFor(() => expect(saved).not.toBeNull());
    const days = (saved as unknown as { days: { day: number; closed: boolean }[] }).days;
    expect(days[6]).toMatchObject({ day: 6, closed: true });
    expect((saved as unknown as { uses_own_rider: boolean }).uses_own_rider).toBe(false);
  });
});

describe("CheckInCard (M3a/M3b)", () => {
  function serveCheckIn(answer: string | null) {
    const posts: Record<string, unknown>[] = [];
    server.use(
      http.get(`${API}/api/merchant/checkin`, () =>
        HttpResponse.json({
          date: "2026-11-30",
          answer,
          opens: null,
          closes: null,
          reason: "",
          message: "",
          usual_opens: "08:00",
          usual_closes: "17:00",
          usual_closed: false,
        }),
      ),
      http.post(`${API}/api/merchant/checkin`, async ({ request }) => {
        posts.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json({ date: "2026-11-30", answer: "usual" });
      }),
    );
    return posts;
  }

  it("answers usual hours with one tap", async () => {
    const posts = serveCheckIn(null);
    const user = userEvent.setup();
    renderWithQuery(<CheckInCard />);

    expect(await screen.findByText("Are you open today?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Yes, usual hours (08:00–17:00)" }));

    await vi.waitFor(() => expect(posts).toEqual([{ answer: "usual" }]));
  });

  it("closes for the day with a private reason and a message", async () => {
    const posts = serveCheckIn(null);
    const user = userEvent.setup();
    renderWithQuery(<CheckInCard />);

    await user.click(await screen.findByRole("button", { name: "Closed today" }));
    await user.selectOptions(screen.getByLabelText("Reason (only Openow sees this)"), "holiday");
    await user.type(screen.getByLabelText("Message for customers (optional)"), "Back Monday");
    await user.clear(screen.getByLabelText("Days closed"));
    await user.type(screen.getByLabelText("Days closed"), "2");
    await user.click(screen.getByRole("button", { name: "Close the shop" }));

    await vi.waitFor(() =>
      expect(posts).toEqual([
        { answer: "closed", reason: "holiday", message: "Back Monday", days: 2 },
      ]),
    );
  });

  it("shows today's answer once given", async () => {
    serveCheckIn("usual");
    renderWithQuery(<CheckInCard />);

    expect(await screen.findByText("Open today on your usual hours.")).toBeTruthy();
  });
});


describe("Check-in first (M1)", () => {
  it("must answer: only the question shows, then the orders board", async () => {
    let answered = false;
    server.use(
      http.get(`${API}/api/merchant/shop`, () => HttpResponse.json(SHOP)),
      http.get(`${API}/api/merchant/checkin`, () =>
        HttpResponse.json(answered ? checkIn({ answer: "usual" }) : checkIn({ must_answer: true })),
      ),
      http.post(`${API}/api/merchant/checkin`, () => {
        answered = true;
        return HttpResponse.json(checkIn({ answer: "usual" }));
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);

    expect(await screen.findByRole("heading", { name: "Are you open today?" })).toBeTruthy();
    expect(screen.queryByText("Board")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Yes, usual hours/ }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/merchant/orders"));
  });

  it("before the window: work as usual, with the time the question opens", async () => {
    const opensAt = new Date(Date.now() + 60 * 60 * 1000);
    const expected = opensAt.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Manila",
    });
    server.use(
      http.get(`${API}/api/merchant/shop`, () => HttpResponse.json(SHOP)),
      http.get(`${API}/api/merchant/checkin`, () =>
        HttpResponse.json(checkIn({ window_opens_at: opensAt.toISOString() })),
      ),
    );
    renderWithQuery(<MerchantGate>{() => <p>Board</p>}</MerchantGate>);

    expect(await screen.findByText("Board")).toBeTruthy();
    expect(screen.getByText(`Check-in opens at ${expected}.`)).toBeTruthy();
  });
});


describe("Change today's answer (M2)", () => {
  function serve(today: Record<string, unknown>) {
    const posts: Record<string, unknown>[] = [];
    server.use(
      http.get(`${API}/api/merchant/checkin`, () => HttpResponse.json(checkIn(today))),
      http.post(`${API}/api/merchant/checkin`, async ({ request }) => {
        posts.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json(checkIn({ answer: "usual" }));
      }),
    );
    return posts;
  }

  it("reopens a shop closed today with a reason (M9)", async () => {
    const posts = serve({ answer: "closed" });
    const user = userEvent.setup();
    renderWithQuery(<CheckInCard />);

    expect(await screen.findByText("You can change this anytime.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Reopen today" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Why change today's answer?" });
    await user.click(within(dialog).getByRole("radio", { name: "Customer asked" }));
    await user.click(within(dialog).getByRole("button", { name: "Change answer" }));

    await vi.waitFor(() =>
      expect(posts).toEqual([{ answer: "usual", change_reason: "Customer asked" }]),
    );
  });

  it("changes the answer", async () => {
    serve({ answer: "usual" });
    const user = userEvent.setup();
    renderWithQuery(<CheckInCard />);

    await user.click(await screen.findByRole("button", { name: "Change answer" }));

    expect(screen.getByRole("button", { name: "Closed today" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Open, different hours/ })).toBeTruthy();
  });

  it("can change the answer at any hour; no lock text", async () => {
    serve({ answer: "closed" });
    renderWithQuery(<CheckInCard />);

    expect(await screen.findByRole("button", { name: "Reopen today" })).toBeTruthy();
    expect(screen.queryByText(/locked/)).toBeNull();
    expect(screen.getByText("You can change this anytime.")).toBeTruthy();
  });
});

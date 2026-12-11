import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MapMountOptions } from "@/components/map/MapPin";
import { useCartStore } from "@/features/customer/cart/store";
import { API, server } from "@/test/msw";
import { pickPlace } from "@/test/places";
import { renderWithQuery } from "@/test/render";

import { CartScreen } from "../CartScreen";
import { CheckoutScreen } from "../CheckoutScreen";


const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: push }),
  usePathname: () => "/checkout",
}));

const ME = { role: "customer", mobile: "+639171234567", name: "", status: "active" };

function quote(overrides = {}) {
  return {
    shop_id: 7,
    lines: [],
    items_total: "535.00",
    delivery_fee: "49.00",
    service_fee: "5.00",
    discount: "0.00",
    total: "589.00",
    shop_location: { lat: 11.7, lng: 122.36 },
    distance_km: "1.00",
    far: false,
    deliverable: true,
    undeliverable_reason: "",
    ...overrides,
  };
}

const MAP_CONFIG = { styleUrl: "https://basemaps.example.test/style.json", rasterUrl: "" };

/** C8: the pin is required, so this map drops one at once. */
function renderCheckout() {
  const driver = {
    mount: (options: MapMountOptions) => {
      queueMicrotask(() => options.onPick({ latitude: 11.71, longitude: 122.37 }));
      return { setPin: vi.fn(), destroy: vi.fn() };
    },
  };
  return renderWithQuery(<CheckoutScreen mapDriver={driver} mapConfig={MAP_CONFIG} />);
}

let ids: unknown[] = [];
let quoted: unknown[] = [];
let placed: { body: Record<string, unknown>; key: string | null }[] = [];

beforeEach(() => {
  push.mockReset();
  quoted = [];
  placed = [];
  ids = [];
  useCartStore.getState().clear();
  useCartStore.getState().add(
    { id: 7, name: "Lola's Kitchen" },
    {
      productId: 10,
      name: "Chicken adobo",
      unitPrice: "250.00",
      optionIds: [5],
      optionNames: ["Extra rice"],
      quantity: 1,
      note: "",
    },
  );
  useCartStore.getState().add(
    { id: 7, name: "Lola's Kitchen" },
    {
      productId: 11,
      name: "Garlic rice",
      unitPrice: "95.00",
      optionIds: [],
      optionNames: [],
      quantity: 3,
      note: "",
    },
  );
  server.use(
    http.post(`${API}/api/orders/quote`, async ({ request }) => {
      const body = (await request.json()) as { senior_pwd?: boolean };
      quoted.push(body);
      return HttpResponse.json(
        body.senior_pwd ? quote({ discount: "50.00", total: "539.00" }) : quote(),
      );
    }),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(ME)),
    http.get(`${API}/api/me/addresses`, () => HttpResponse.json([])),
    http.get(`${API}/api/me/discount-ids`, () => HttpResponse.json(ids)),
    http.post(`${API}/api/orders`, async ({ request }) => {
      placed.push({
        body: (await request.json()) as Record<string, unknown>,
        key: request.headers.get("Idempotency-Key"),
      });
      return HttpResponse.json({ id: 42, status: "new" }, { status: 201 });
    }),
  );
});

describe("CartScreen (C2c)", () => {
  it("shows every peso from the server quote", async () => {
    renderWithQuery(<CartScreen />);

    expect(await screen.findByText("₱589.00")).toBeTruthy();
    const totals = screen.getByRole("region", { name: "Cash to prepare" });
    expect(within(totals).getByText("₱535.00")).toBeTruthy();
    expect(within(totals).getByText("₱49.00")).toBeTruthy();
    expect(within(totals).getByText("₱5.00")).toBeTruthy();
    expect(screen.getByText("Extra rice")).toBeTruthy();
    expect(quoted[0]).toMatchObject({
      lines: [
        { product_id: 10, quantity: 1, option_ids: [5], note: "" },
        { product_id: 11, quantity: 3, option_ids: [], note: "" },
      ],
    });
  });

  it("changes quantities and re-quotes", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CartScreen />);

    await screen.findByText("₱589.00");
    await user.click(screen.getByRole("button", { name: "One more Chicken adobo" }));

    expect(useCartStore.getState().items[0].quantity).toBe(2);
    await vi.waitFor(() => expect(quoted.length).toBeGreaterThan(1));
  });

  it("is empty with a link home when there is nothing in the cart", () => {
    useCartStore.getState().clear();
    renderWithQuery(<CartScreen />);

    expect(screen.getByText("Your cart is empty.")).toBeTruthy();
  });

  it("explains when the shop can no longer take the order", async () => {
    server.use(
      http.post(`${API}/api/orders/quote`, () =>
        HttpResponse.json(
          { field: "shop", detail: "This shop can't take orders right now." },
          { status: 400 },
        ),
      ),
    );
    renderWithQuery(<CartScreen />);

    expect(await screen.findByText("This shop can't take orders right now.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Checkout" })).toBeNull();
  });
});

async function fillDetails(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Full name"), "Juan dela Cruz");
  await pickPlace(user, "Poblacion");
  await user.type(screen.getByLabelText("Street and house number"), "12 Rizal St.");
  await user.type(screen.getByLabelText("Landmark"), "Blue gate");
}

describe("CheckoutScreen (C3a, C4a)", () => {
  it("opens and places an order over HTTP when randomUUID is unavailable", async () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    try {
      const user = userEvent.setup();
      renderCheckout();
      await fillDetails(user);
      await user.click(screen.getByRole("button", { name: /Place order/ }));
      await user.click(await screen.findByRole("button", { name: "Confirm and place" }));

      await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/orders/42"));
      expect(placed).toHaveLength(1);
      expect(placed[0].key).toMatch(/^[0-9a-f]{32}$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("places the order with the details, the bill and one Idempotency-Key", async () => {
    const user = userEvent.setup();
    renderCheckout();

    await fillDetails(user);
    await user.click(screen.getByRole("radio", { name: "₱1,000" }));
    expect(screen.getByText("Your change: ₱411.00")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    await user.click(await screen.findByRole("button", { name: "Confirm and place" }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/orders/42"));
    expect(placed[0].body).toMatchObject({
      name: "Juan dela Cruz",
      barangay: "Poblacion",
      place: "060412013",
      street: "12 Rizal St.",
      landmark: "Blue gate",
      bill: "1000.00",
      senior_pwd: false,
    });
    expect(placed[0].key).toMatch(/.{8,}/);
    expect(useCartStore.getState().items).toEqual([]);
  });

  it("requires the landmark", async () => {
    const user = userEvent.setup();
    renderCheckout();

    await user.type(await screen.findByLabelText("Full name"), "Juan");
    await user.click(screen.getByRole("button", { name: /Place order/ }));

    expect(await screen.findByText("Add a landmark the rider can see.")).toBeTruthy();
    expect(placed).toEqual([]);
  });

  it("Senior/PWD tick re-prices with the discount and reminds about the ID", async () => {
    const user = userEvent.setup();
    renderCheckout();

    await user.click(await screen.findByRole("checkbox", { name: /Senior or PWD/ }));

    expect(await screen.findByText("−₱50.00")).toBeTruthy();
    expect(screen.getByText("Upload your ID")).toBeTruthy();
  });

  it("shows the limit message when there are too many open orders", async () => {
    server.use(
      http.post(`${API}/api/orders`, () =>
        HttpResponse.json(
          { field: "limits", detail: "You can have up to 1 open order at a time." },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderCheckout();

    await fillDetails(user);
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    await user.click(await screen.findByRole("button", { name: "Confirm and place" }));

    expect(await screen.findByText("You can have up to 1 open order at a time.")).toBeTruthy();
    expect(useCartStore.getState().items).toHaveLength(2);
  });

  it("asks a signed-out customer to sign in first", async () => {
    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({}, { status: 403 })));
    renderCheckout();

    const link = await screen.findByRole("link", { name: "Sign in to order" });
    expect(link.getAttribute("href")).toBe("/sign-in?next=/checkout");
  });
});


describe("Pin on the map (C1)", () => {
  it("sends the pin with the quote and the order", async () => {
    const mounted: MapMountOptions[] = [];
    const driver = {
      mount: (options: MapMountOptions) => {
        mounted.push(options);
        return { setPin: vi.fn(), destroy: vi.fn() };
      },
    };
    const user = userEvent.setup();
    renderWithQuery(
      <CheckoutScreen
        mapDriver={driver}
        mapConfig={{ styleUrl: "https://basemaps.example.test/style.json", rasterUrl: "" }}
      />,
    );

    await fillDetails(user);
    await vi.waitFor(() => expect(mounted.length).toBeGreaterThan(0));
    act(() => mounted.at(-1)!.onPick({ latitude: 11.71, longitude: 122.37 }));
    await vi.waitFor(() =>
      expect(quoted.at(-1)).toMatchObject({ pin: { lat: 11.71, lng: 122.37 } }),
    );
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    await user.click(await screen.findByRole("button", { name: "Confirm and place" }));

    await vi.waitFor(() => expect(placed).toHaveLength(1));
    expect(placed[0].body).toMatchObject({ pin: { lat: 11.71, lng: 122.37 } });
  });
});


describe("Confirm your order (C2)", () => {
  it("shows everything to confirm before placing", async () => {
    const user = userEvent.setup();
    renderCheckout();

    await fillDetails(user);
    await user.type(screen.getByLabelText("Note for the rider (optional)"), "Call on arrival");
    await user.click(screen.getByRole("radio", { name: "₱1,000" }));
    await user.click(screen.getByRole("button", { name: /Place order/ }));

    const dialog = await screen.findByRole("dialog", { name: "Confirm your order" });
    for (const text of [
      "Juan dela Cruz",
      "+639171234567",
      "12 Rizal St., Poblacion",
      "Blue gate",
      "Call on arrival",
      "1 × Chicken adobo (Extra rice)",
      "3 × Garlic rice",
      "₱589.00",
      "₱1,000.00",
      "₱411.00",
    ]) {
      expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(placed).toEqual([]);
  });

  it("Edit goes back to the form without placing", async () => {
    const user = userEvent.setup();
    renderCheckout();

    await fillDetails(user);
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    await user.click(await screen.findByRole("button", { name: "Edit" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect((screen.getByLabelText("Landmark") as HTMLInputElement).value).toBe("Blue gate");
    expect(placed).toEqual([]);
  });

  it("confirm places the order once, with one Idempotency-Key", async () => {
    const user = userEvent.setup();
    renderCheckout();

    await fillDetails(user);
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    const confirm = await screen.findByRole("button", { name: "Confirm and place" });
    await user.dblClick(confirm);

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/orders/42"));
    expect(placed).toHaveLength(1);
  });

  it("says when the Senior/PWD discount is claimed", async () => {
    ids = [{ id: 3, kind: "senior", name_on_id: "Lola Cruz", status: "pending", reason: "" }];
    const user = userEvent.setup();
    renderCheckout();

    await fillDetails(user);
    await user.click(screen.getByRole("checkbox", { name: /Senior or PWD/ }));
    await screen.findByText("−₱50.00");
    await user.click(await screen.findByRole("radio", { name: "Senior ID of Lola Cruz" }));
    await user.click(screen.getByRole("button", { name: /Place order/ }));

    const dialog = await screen.findByRole("dialog", { name: "Confirm your order" });
    expect(within(dialog).getByText(/Senior\/PWD discount claimed: show your ID/)).toBeTruthy();
  });
});


describe("Required parts (C8)", () => {
  it("asks for the ID when the discount is ticked", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await fillDetails(user);
    await user.click(screen.getByRole("checkbox", { name: /Senior or PWD/ }));
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    expect(await screen.findByText(/Choose or upload your Senior or PWD ID/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks for the pin", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CheckoutScreen />);
    await fillDetails(user);
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    expect(await screen.findByText(/Put the pin on your house/)).toBeTruthy();
  });
});

describe("Cash limit (T2)", () => {
  function limit(cod_limit: string, online_available = true) {
    server.use(
      http.get(`${API}/api/me/cod-limit`, () =>
        HttpResponse.json({
          tier: "basic",
          cod_limit,
          downpayment_percent: 50,
          online_available,
          message: `As a Basic customer you can pay up to ₱${cod_limit} in cash.`,
        }),
      ),
    );
  }

  it("shows the limit before checkout", async () => {
    limit("1000");
    renderCheckout();
    expect(await screen.findByText("As a Basic customer you can pay up to ₱1000 in cash.")).toBeTruthy();
    expect(screen.queryByText(/need online payment/)).toBeNull();
  });

  it("above the limit, offers a down payment and sends it", async () => {
    limit("500");
    server.use(
      http.post(`${API}/api/orders/quote`, () => HttpResponse.json({ ...quote(), online_available: true })),
    );
    renderCheckout();
    expect(await screen.findByText(/need online payment or a down payment/)).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByLabelText(/Down payment of ₱295.00 online/));
    expect(screen.queryByText(/need online payment or a down payment/)).toBeNull();
  });

  it("says when the shop has no QR", async () => {
    limit("500", false);
    renderCheckout();
    expect(await screen.findByText(/need online payment, and this shop doesn't take it yet/)).toBeTruthy();
  });
});

describe("Balik Suki at checkout (T3)", () => {
  it("shows the reward and sends reward_id", async () => {
    useCartStore.getState().setReward({ id: 7, name: "Lola's Kitchen" }, { id: 3, name: "Chicken adobo", points: 50 });
    const user = userEvent.setup();
    renderCheckout();
    expect(await screen.findByText(/Balik Suki reward: Chicken adobo, free/)).toBeTruthy();
    await fillDetails(user);
    await user.click(screen.getByRole("radio", { name: "₱1,000" }));
    await user.click(screen.getByRole("button", { name: /Place order/ }));
    await user.click(await screen.findByRole("button", { name: "Confirm and place" }));
    await vi.waitFor(() => expect(placed[0]?.body).toMatchObject({ reward_id: 3 }));
    expect(useCartStore.getState().reward).toBeNull();
  });
});

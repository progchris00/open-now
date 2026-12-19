import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCartStore } from "@/features/customer/cart/store";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ShopPage } from "../ShopPage";


vi.mock("next/navigation", () => ({ usePathname: () => "/shops/7" }));

function shopBody(overrides = {}) {
  return {
    id: 7,
    name: "Lola's Kitchen",
    category: "food",
    category_kind: "delivery",
    area: 1,
    barangay: "Poblacion",
    street: "Rizal St.",
    landmark: "Near the plaza",
    description: "Home cooking",
    is_open: true,
    can_order: true,
    opens: "08:00",
    closes: "20:00",
    delivery_fee_estimate: "49.15",
    products: [
      {
        id: 10,
        name: "Chicken adobo",
        price: "250.00",
        section: "Mains",
        description: "With rice",
        photo_url: "",
        available: true,
        options: [
          { id: 5, name: "Extra rice", price_change: "20.00" },
          { id: 6, name: "Small", price_change: "-50.00" },
        ],
      },
      {
        id: 11,
        name: "Halo-halo",
        price: "95.00",
        section: "Desserts",
        description: "",
        photo_url: "",
        available: false,
        options: [],
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  useCartStore.getState().clear();
  server.use(http.get(`${API}/api/shops/7`, () => HttpResponse.json(shopBody())));
});

describe("ShopPage (C2)", () => {
  it("shows the shop header and products by section", async () => {
    renderWithQuery(<ShopPage shopId={7} />);

    expect(await screen.findByRole("heading", { name: "Lola's Kitchen" })).toBeTruthy();
    expect(screen.getByText(/08:00–20:00/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Mains" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Desserts" })).toBeTruthy();
  });

  it("greys out sold-out products", async () => {
    renderWithQuery(<ShopPage shopId={7} />);

    const soldOut = await screen.findByRole("button", { name: /Halo-halo/ });
    expect(soldOut.hasAttribute("disabled")).toBe(true);
    expect(within(soldOut).getByText("Sold out")).toBeTruthy();
  });

  it("item sheet: options change the price and add to the cart", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ShopPage shopId={7} />);

    await user.click(await screen.findByRole("button", { name: /Chicken adobo/ }));
    const sheet = screen.getByRole("dialog", { name: "Chicken adobo" });
    await user.click(within(sheet).getByRole("checkbox", { name: /Extra rice/ }));
    await user.click(within(sheet).getByRole("button", { name: "More" }));
    await user.type(within(sheet).getByLabelText("Note for the shop"), "No onions");
    await user.click(within(sheet).getByRole("button", { name: /Add to cart/ }));

    const { items, shop } = useCartStore.getState();
    expect(shop).toEqual({ id: 7, name: "Lola's Kitchen" });
    expect(items[0]).toMatchObject({
      productId: 10,
      unitPrice: "270.00",
      optionIds: [5],
      optionNames: ["Extra rice"],
      quantity: 2,
      note: "No onions",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("link", { name: /View cart/ }).textContent).toContain("2 items");
  });

  it("asks before replacing a cart from another shop", async () => {
    useCartStore.getState().add(
      { id: 99, name: "Other shop" },
      {
        productId: 1,
        name: "Bread",
        unitPrice: "10.00",
        optionIds: [],
        optionNames: [],
        quantity: 1,
        note: "",
      },
    );
    const user = userEvent.setup();
    renderWithQuery(<ShopPage shopId={7} />);

    await user.click(await screen.findByRole("button", { name: /Chicken adobo/ }));
    await user.click(screen.getByRole("button", { name: /Add to cart/ }));

    expect(screen.getByText(/Your cart has items from Other shop/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Start a new cart" }));
    expect(useCartStore.getState().shop?.id).toBe(7);
  });

  it("a closed shop shows its products but cannot take orders", async () => {
    server.use(
      http.get(`${API}/api/shops/7`, () =>
        HttpResponse.json(shopBody({ is_open: false, can_order: false })),
      ),
    );
    renderWithQuery(<ShopPage shopId={7} />);

    expect(await screen.findByText(/Closed now, ordering off/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Chicken adobo/ }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("shows not found for a missing shop and an error with retry otherwise", async () => {
    server.use(
      http.get(`${API}/api/shops/7`, () => HttpResponse.json({}, { status: 404 })),
    );
    const { unmount } = renderWithQuery(<ShopPage shopId={7} />);
    expect(await screen.findByText("This shop is not available.")).toBeTruthy();
    unmount();

    server.use(
      http.get(`${API}/api/shops/7`, () => HttpResponse.json({}, { status: 500 })),
    );
    renderWithQuery(<ShopPage shopId={7} />);
    expect(await screen.findByText("The shop could not be loaded.")).toBeTruthy();
  });
});

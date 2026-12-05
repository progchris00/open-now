import { beforeEach, describe, expect, it } from "vitest";

import { cartCount, cartSubtotal, type CartItem, useCartStore } from "../store";


const shopA = { id: 1, name: "Lola's" };
const shopB = { id: 2, name: "Tindahan" };

function item(overrides: Partial<CartItem> = {}): Omit<CartItem, "key"> {
  return {
    productId: 10,
    name: "Adobo",
    unitPrice: "250.00",
    optionIds: [],
    optionNames: [],
    quantity: 1,
    note: "",
    ...overrides,
  };
}

beforeEach(() => {
  useCartStore.getState().clear();
});

describe("cart store", () => {
  it("adds items and works out the count and subtotal", () => {
    const cart = useCartStore.getState();
    cart.add(shopA, item({ quantity: 2 }));
    cart.add(shopA, item({ productId: 11, name: "Rice", unitPrice: "35.50" }));

    const state = useCartStore.getState();
    expect(state.shop).toEqual(shopA);
    expect(cartCount(state)).toBe(3);
    expect(cartSubtotal(state)).toBe("535.50");
  });

  it("merges the same product with the same options and note", () => {
    const cart = useCartStore.getState();
    cart.add(shopA, item({ optionIds: [5] }));
    cart.add(shopA, item({ optionIds: [5] }));
    cart.add(shopA, item({ optionIds: [6] }));

    const { items } = useCartStore.getState();
    expect(items).toHaveLength(2);
    expect(items[0].quantity).toBe(2);
  });

  it("keeps one shop per cart: adding from another shop is refused", () => {
    const cart = useCartStore.getState();
    cart.add(shopA, item());

    expect(cart.add(shopB, item({ productId: 20 }))).toBe("other-shop");
    expect(useCartStore.getState().shop).toEqual(shopA);
  });

  it("replaces the cart when asked to start over with another shop", () => {
    const cart = useCartStore.getState();
    cart.add(shopA, item());
    cart.replace(shopB, item({ productId: 20 }));

    const state = useCartStore.getState();
    expect(state.shop).toEqual(shopB);
    expect(state.items.map((line) => line.productId)).toEqual([20]);
  });

  it("changes quantities and removes a line at zero", () => {
    const cart = useCartStore.getState();
    cart.add(shopA, item());
    const key = useCartStore.getState().items[0].key;

    cart.setQuantity(key, 4);
    expect(useCartStore.getState().items[0].quantity).toBe(4);

    cart.setQuantity(key, 0);
    expect(useCartStore.getState().items).toEqual([]);
    expect(useCartStore.getState().shop).toBeNull();
  });

  it("is remembered on the device", () => {
    useCartStore.getState().add(shopA, item());

    const saved = JSON.parse(localStorage.getItem("openow-cart") ?? "{}");
    expect(saved.state.items).toHaveLength(1);
  });
});

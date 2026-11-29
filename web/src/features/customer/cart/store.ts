/**
 * The cart (S1-13.1): one shop per cart, remembered on the device.
 * Prices are copies for display; the server re-prices every order.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { fromCentavos, toCentavos } from "@/lib/money";

export type CartShop = { id: number; name: string };

export type CartItem = {
  key: string;
  productId: number;
  name: string;
  /** Product price plus its chosen options, as a decimal string. */
  unitPrice: string;
  optionIds: number[];
  optionNames: string[];
  quantity: number;
  note: string;
};

type NewItem = Omit<CartItem, "key">;

type CartState = {
  shop: CartShop | null;
  items: CartItem[];
  /** Add to the cart; "other-shop" if the cart holds another shop's items. */
  add: (shop: CartShop, item: NewItem) => "added" | "other-shop";
  replace: (shop: CartShop, item: NewItem) => void;
  setQuantity: (key: string, quantity: number) => void;
  clear: () => void;
};

function keyOf(item: NewItem): string {
  return [item.productId, [...item.optionIds].sort().join("."), item.note.trim()].join("|");
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      shop: null,
      items: [],
      add: (shop, item) => {
        const state = get();
        if (state.shop && state.shop.id !== shop.id && state.items.length > 0) {
          return "other-shop";
        }
        const key = keyOf(item);
        const existing = state.items.find((line) => line.key === key);
        set({
          shop,
          items: existing
            ? state.items.map((line) =>
                line.key === key
                  ? { ...line, quantity: line.quantity + item.quantity }
                  : line,
              )
            : [...state.items, { ...item, key }],
        });
        return "added";
      },
      replace: (shop, item) => set({ shop, items: [{ ...item, key: keyOf(item) }] }),
      setQuantity: (key, quantity) => {
        const items =
          quantity <= 0
            ? get().items.filter((line) => line.key !== key)
            : get().items.map((line) => (line.key === key ? { ...line, quantity } : line));
        set({ items, shop: items.length ? get().shop : null });
      },
      clear: () => set({ shop: null, items: [] }),
    }),
    {
      name: "openow-cart",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ shop: state.shop, items: state.items }),
      // Read from the device after the first render (app/providers.tsx).
      skipHydration: true,
    },
  ),
);

type Totals = Pick<CartState, "items">;

export function cartCount({ items }: Totals): number {
  return items.reduce((sum, line) => sum + line.quantity, 0);
}

export function cartSubtotal({ items }: Totals): string {
  return fromCentavos(
    items.reduce((sum, line) => sum + toCentavos(line.unitPrice) * line.quantity, 0),
  );
}

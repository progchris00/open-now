"use client";

import { createContext, useContext, useMemo, useRef, useState } from "react";
import type { CartAddition } from "../../components/MenuItemCard";

export type CartLine = CartAddition & { lineId: string };

type CartContextValue = {
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  deliveryAddress: string;
  setDeliveryAddress: (address: string) => void;
  deliveryInstructions: string;
  setDeliveryInstructions: (instructions: string) => void;
  addLine: (addition: CartAddition) => void;
  setLineQuantity: (lineId: string, quantity: number) => void;
  removeLine: (lineId: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const nextLineId = useRef(0);

  const value = useMemo<CartContextValue>(() => ({
    lines,
    itemCount: lines.reduce((count, line) => count + line.quantity, 0),
    subtotal: lines.reduce((total, line) => total + line.totalPrice, 0),
    deliveryAddress,
    setDeliveryAddress,
    deliveryInstructions,
    setDeliveryInstructions,
    addLine(addition) {
      nextLineId.current += 1;
      setLines((current) => [
        ...current,
        { ...addition, lineId: `cart-line-${nextLineId.current}` },
      ]);
    },
    setLineQuantity(lineId, quantity) {
      if (quantity < 1) return;
      setLines((current) => current.map((line) => line.lineId === lineId
        ? { ...line, quantity, totalPrice: line.unitPrice * quantity }
        : line));
    },
    removeLine(lineId) {
      setLines((current) => current.filter((line) => line.lineId !== lineId));
    },
    clearCart() {
      setLines([]);
    },
  }), [deliveryAddress, deliveryInstructions, lines]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside CartProvider.");
  return value;
}

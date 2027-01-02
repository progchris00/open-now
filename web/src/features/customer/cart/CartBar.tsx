"use client";

/** The cart bar: item count, subtotal and a link to the cart (C2). */
import Link from "next/link";

import { formatPeso } from "@/lib/money";

import { cartCount, cartSubtotal, useCartStore } from "./store";

export function CartBar({ className = "" }: { className?: string }) {
  const items = useCartStore((state) => state.items);
  const shop = useCartStore((state) => state.shop);
  const count = cartCount({ items });
  if (count === 0 || !shop) return null;

  return (
    <Link
      href="/cart"
      className={`flex items-center justify-between gap-3 rounded-card bg-brand px-5 py-3 font-bold text-white ${className}`}
    >
      <span>
        View cart · {count} {count === 1 ? "item" : "items"}
      </span>
      <span>{formatPeso(cartSubtotal({ items }))}</span>
    </Link>
  );
}

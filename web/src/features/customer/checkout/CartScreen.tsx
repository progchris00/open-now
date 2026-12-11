"use client";

/**
 * C2c Cart (S2-08.2): quantities and every peso before checkout. The
 * amounts come from the server quote, never from the browser's sums.
 */
import Link from "next/link";

import { errorMessage } from "@/api/client";
import { useQuote } from "@/api/orders";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { useCartStore } from "@/features/customer/cart/store";
import { formatPeso, fromCentavos, toCentavos } from "@/lib/money";

import { CashBox } from "./CashBox";
import { apiLines } from "./lines";

export function CartScreen() {
  const items = useCartStore((state) => state.items);
  const shop = useCartStore((state) => state.shop);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const quote = useQuote(
    items.length ? { lines: apiLines(items), senior_pwd: false } : null,
  );

  if (items.length === 0 || !shop) {
    return (
      <EmptyState title="Your cart is empty.">
        <Link href="/" className="font-bold text-brand underline">
          Find a shop
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
      <Card className="grid gap-3">
        <h1 className="text-2xl font-bold">Your cart</h1>
        <p className="text-muted">From {shop.name}</p>
        <ul className="grid divide-y divide-line">
          {items.map((item) => (
            <li key={item.key} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{item.name}</p>
                {item.optionNames.length > 0 && (
                  <p className="text-sm text-muted">{item.optionNames.join(", ")}</p>
                )}
                {item.note && <p className="text-sm text-muted">Note: {item.note}</p>}
                <p className="text-sm">
                  {formatPeso(fromCentavos(toCentavos(item.unitPrice) * item.quantity))}
                </p>
              </div>
              <div className="flex items-center gap-2" role="group" aria-label={`Quantity of ${item.name}`}>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`One less ${item.name}`}
                  onClick={() => setQuantity(item.key, item.quantity - 1)}
                >
                  −
                </Button>
                <span className="min-w-6 text-center font-bold">{item.quantity}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`One more ${item.name}`}
                  onClick={() => setQuantity(item.key, item.quantity + 1)}
                >
                  +
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="grid gap-4 xl:sticky xl:top-24">
        {quote.isPending && <LoadingState label="Working out the total…" />}
        {quote.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(quote.error, "The total could not be worked out. Try again.")}
          </p>
        )}
        {quote.data && !quote.isError && (
          <>
            <CashBox quote={quote.data} />
            <p className="text-sm text-muted">
              The delivery fee is an estimate until you add your address.
            </p>
            <Link href="/checkout" className={buttonVariants({ size: "lg" })}>
              Checkout
            </Link>
          </>
        )}
      </Card>
    </div>
  );
}

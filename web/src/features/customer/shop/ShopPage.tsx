"use client";

/**
 * C2 Add items (S1-13.1): the shop header, products by section, the item
 * sheet and the cart bar. Phone: one column with the cart bar at the
 * bottom. Desktop: products on the left, the cart summary always visible
 * on the right (C2a web).
 */
import { MessageShop } from "@/features/chat/MessageShop";
import { SukiPanel } from "@/features/suki/SukiPanel";
import { useState } from "react";

import { type Product, useShop } from "@/api/catalog";
import { ApiError } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Photo } from "@/components/ui/photo";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { CartBar } from "@/features/customer/cart/CartBar";
import { useCartStore } from "@/features/customer/cart/store";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { type ItemChoice, ItemSheet } from "./ItemSheet";
import { ShopRating, ShopReviews } from "./ShopReviews";
import { ShopWeek } from "./ShopWeek";

type Pending = { product: Product; choice: ItemChoice };

function bySection(products: Product[]): [string, Product[]][] {
  const sections = new Map<string, Product[]>();
  for (const product of products) {
    const name = product.section || "Menu";
    sections.set(name, [...(sections.get(name) ?? []), product]);
  }
  return [...sections];
}

export function ShopPage({ shopId }: { shopId: number }) {
  const shop = useShop(shopId);
  const add = useCartStore((state) => state.add);
  const replace = useCartStore((state) => state.replace);
  const cartShop = useCartStore((state) => state.shop);
  const [open, setOpen] = useState<Product | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  if (shop.isPending) return <LoadingState label="Loading the shop…" />;
  if (shop.isError) {
    return shop.error instanceof ApiError && shop.error.status === 404 ? (
      <EmptyState title="This shop is not available." />
    ) : (
      <ErrorState
        message="The shop could not be loaded."
        onRetry={() => void shop.refetch()}
      />
    );
  }

  const data = shop.data;
  const cartShopInfo = { id: data.id, name: data.name };
  const toLine = (product: Product, choice: ItemChoice) => ({
    productId: product.id ?? 0,
    name: product.name,
    ...choice,
  });

  const onAdd = (product: Product, choice: ItemChoice) => {
    setOpen(null);
    if (add(cartShopInfo, toLine(product, choice)) === "other-shop") {
      setPending({ product, choice });
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
      <div className="grid gap-6">
        <header className="grid gap-3 md:grid-cols-[14rem_minmax(0,1fr)] md:items-center">
          <Photo src={data.photo_url} alt={data.name} label="Shop photo" className="h-32" sizes="(min-width: 768px) 14rem, 100vw" />
          <div className="grid gap-1">
            <h1 className="text-2xl font-bold">{data.name}</h1>
            <ShopRating shopId={data.id} />
            <p className="text-muted">
              {[
                data.opens && data.closes ? `Today ${data.opens}–${data.closes}` : null,
                `${formatPeso(data.delivery_fee_estimate)} delivery`,
                data.landmark,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div>
              <Badge tone={data.can_order ? "good" : "neutral"}>
                {data.can_order ? "Open" : "Closed now, ordering off"}
              </Badge>
            </div>
          </div>
        </header>
        {data.week && <ShopWeek week={data.week} closures={data.closures ?? []} />}
        <ShopReviews shopId={data.id} />

        {data.products.length === 0 && <EmptyState title="No products yet." />}
        {bySection(data.products).map(([section, products]) => (
          <section key={section} aria-labelledby={`sec-${section}`} className="grid gap-2">
            <h2 id={`sec-${section}`} className="font-bold">
              {section}
            </h2>
            <div className="grid gap-2 md:grid-cols-2">
              {products.map((product) => {
                const orderable = data.can_order && product.available !== false;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={!orderable}
                    onClick={() => setOpen(product)}
                    className={cn(
                      "flex items-center gap-3 rounded-card border border-line bg-surface p-3 text-left",
                      orderable ? "hover:bg-canvas" : "cursor-not-allowed opacity-60",
                    )}
                  >
                    <Photo src={product.photo_url} alt={product.name} label="Photo" className="size-16 min-h-0 shrink-0" placeholderClassName="text-[0]" sizes="4rem" />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate font-bold">{product.name}</span>
                      <span className="text-sm text-muted">{formatPeso(product.price)}</span>
                    </span>
                    {product.available === false ? (
                      <Badge>Sold out</Badge>
                    ) : (
                      orderable && <span className="font-bold text-brand">Add</span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {/* L1: chat replaces the inquiry form (signed-in customers only). */}
        <MessageShop shopId={data.id} shopName={data.name} />
        <SukiPanel shopId={data.id} shopName={data.name} />
      </div>

      <aside
        aria-label="Your cart"
        className="fixed inset-x-4 bottom-20 z-20 xl:sticky xl:inset-auto xl:top-24 xl:grid xl:gap-3 xl:rounded-card xl:border xl:border-line xl:bg-surface xl:p-5"
      >
        <h2 className="hidden font-bold xl:block">Your cart</h2>
        {!cartShop && (
          <p className="hidden text-muted xl:block">Add items to start your order.</p>
        )}
        <CartBar />
      </aside>

      {open && (
        <ItemSheet
          product={open}
          onAdd={(choice) => onAdd(open, choice)}
          onClose={() => setOpen(null)}
        />
      )}

      {pending && (
        <Dialog title="Start a new cart?" onClose={() => setPending(null)}>
          <p>
            Your cart has items from {cartShop?.name}. One order comes from one shop.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPending(null)}>
              Keep my cart
            </Button>
            <Button
              onClick={() => {
                replace(cartShopInfo, toLine(pending.product, pending.choice));
                setPending(null);
              }}
            >
              Start a new cart
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

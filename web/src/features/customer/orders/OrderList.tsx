"use client";

/**
 * The customer's orders in tabs (C9): Active, Delivered, Cancelled and
 * To review (with a count). Each cancelled row says which and why.
 */
import Link from "next/link";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { type OrderGroup, useOrderCounts, useOrderGroup } from "@/api/reviews";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { isStopped, statusLabel } from "./status";

const TABS: [OrderGroup, string][] = [
  ["active", "Active"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
  ["to_review", "To review"],
];

const EMPTY: Record<OrderGroup, string> = {
  active: "No orders on the way.",
  delivered: "No delivered orders yet.",
  cancelled: "No cancelled orders.",
  to_review: "Nothing to review.",
};

export function OrderList() {
  const [tab, setTab] = useState<OrderGroup>("active");
  const orders = useOrderGroup(tab);
  const counts = useOrderCounts(!orders.isError);
  const toReview = counts.data?.to_review ?? 0;

  if (orders.isError && orders.error instanceof ApiError && orders.error.status === 403) {
    return (
      <EmptyState title="Sign in to see your orders.">
        <Link href="/sign-in?next=/orders" className={buttonVariants({ className: "mt-2" })}>
          Sign in
        </Link>
      </EmptyState>
    );
  }
  const rows = orders.data?.pages.flat() ?? [];

  return (
    <section aria-labelledby="orders-heading" className="grid gap-4">
      <h1 id="orders-heading" className="text-2xl font-bold">
        Your orders
      </h1>
      <div role="tablist" aria-label="Order groups" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-bold",
              tab === value ? "border-brand bg-brand text-surface" : "border-line bg-surface",
            )}
          >
            {label}
            {value === "to_review" && toReview > 0 && (
              <span aria-label={`${toReview} to review`} className="rounded-full bg-danger px-1.5 text-xs text-surface">
                {toReview}
              </span>
            )}
          </button>
        ))}
      </div>
      {orders.isPending && <LoadingState label="Loading your orders…" />}
      {orders.isError && (
        <ErrorState message="Your orders could not be loaded." onRetry={() => void orders.refetch()} />
      )}
      {orders.data && rows.length === 0 && <EmptyState title={EMPTY[tab]} />}
      <ul role="tabpanel" className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((order) => (
          <li key={order.id}>
            <Link
              href={`/orders/${order.id}`}
              className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 hover:bg-canvas"
            >
              <span>
                <span className="block font-bold">{order.shop.name}</span>
                <span className="text-sm text-muted">
                  #{order.id} · {formatPeso(order.total ?? "0")}
                </span>
                {tab === "cancelled" && order.reason && (
                  <span className="block text-sm text-muted">Why: {order.reason}</span>
                )}
                {tab === "to_review" && <span className="block text-sm text-brand">Rate this order</span>}
              </span>
              <Badge tone={isStopped(order.status ?? "new") ? "danger" : "good"}>
                {statusLabel(order.status ?? "new")}
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
      {orders.hasNextPage && (
        <Button
          variant="secondary"
          className="justify-self-center"
          disabled={orders.isFetchingNextPage}
          onClick={() => void orders.fetchNextPage()}
        >
          Show older orders
        </Button>
      )}
    </section>
  );
}

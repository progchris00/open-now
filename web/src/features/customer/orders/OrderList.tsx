"use client";

/** The customer's orders, newest first. */
import Link from "next/link";

import { ApiError } from "@/api/client";
import { useMyOrders } from "@/api/orders";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

import { isStopped, statusLabel } from "./status";

export function OrderList() {
  const orders = useMyOrders();

  if (orders.isPending) return <LoadingState label="Loading your orders…" />;
  if (orders.isError) {
    return orders.error instanceof ApiError && orders.error.status === 403 ? (
      <EmptyState title="Sign in to see your orders.">
        <Link
          href="/sign-in?next=/orders"
          className={buttonVariants({ className: "mt-2" })}
        >
          Sign in
        </Link>
      </EmptyState>
    ) : (
      <ErrorState
        message="Your orders could not be loaded."
        onRetry={() => void orders.refetch()}
      />
    );
  }

  return (
    <section aria-labelledby="orders-heading" className="grid gap-4">
      <h1 id="orders-heading" className="text-2xl font-bold">
        Your orders
      </h1>
      {orders.data.length === 0 && <EmptyState title="No orders yet." />}
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {orders.data.map((order) => (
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
              </span>
              <Badge tone={isStopped(order.status ?? "new") ? "danger" : "good"}>
                {statusLabel(order.status ?? "new")}
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

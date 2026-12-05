"use client";

/**
 * A3 Orders and dispatch (S3-10.2): orders without a rider, the ones no
 * rider accepted first, and assigning an approved rider of the order's
 * area by hand. Desktop: a two-column grid of cards.
 */
import { useState } from "react";

import {
  type AdminRider,
  type DispatchRow,
  useAdminRiders,
  useAssignRider,
  useDispatchList,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

function OrderRow({ order, riders }: { order: DispatchRow; riders: AdminRider[] }) {
  const assign = useAssignRider();
  const [rider, setRider] = useState("");
  const options = riders.filter((r) => r.status === "approved" && r.area === order.area);

  return (
    <article className="grid gap-2 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">Order #{order.id}</h3>
        {order.needs_dispatch ? (
          <Badge tone="danger">No rider accepted</Badge>
        ) : (
          <Badge tone="warning">{order.status}</Badge>
        )}
      </div>
      <p className="text-sm text-muted">
        {order.shop_name} → {order.barangay} · {formatPeso(order.total ?? "0")}
      </p>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (rider) assign.mutate({ order: order.id, rider: Number(rider) });
        }}
      >
        <Field label="Rider" className="flex-1">
          <Select value={rider} onChange={(event) => setRider(event.target.value)}>
            <option value="">Choose…</option>
            {options.map((r) => (
              <option key={r.id} value={String(r.id)}>
                {r.name ? `${r.name} · ` : ""}
                {r.mobile} ({formatPeso(r.cash_on_hand ?? "0")})
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" disabled={!rider || assign.isPending}>
          Assign
        </Button>
      </form>
      {assign.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage(assign.error, "The rider could not be assigned.")}
        </p>
      )}
    </article>
  );
}

export function DispatchScreen() {
  const orders = useDispatchList();
  const riders = useAdminRiders();

  if (orders.isPending || riders.isPending) return <LoadingState />;
  if (orders.isError || riders.isError) {
    return (
      <ErrorState
        message="Dispatch could not be loaded."
        onRetry={() => {
          void orders.refetch();
          void riders.refetch();
        }}
      />
    );
  }

  return (
    <section aria-labelledby="dispatch-heading" className="grid gap-4">
      <h1 id="dispatch-heading" className="text-2xl font-bold">
        Orders and dispatch
      </h1>
      {orders.data.length === 0 && <EmptyState title="Every order has a rider." />}
      <div className="grid gap-3 xl:grid-cols-2">
        {orders.data.map((order) => (
          <OrderRow key={order.id} order={order} riders={riders.data} />
        ))}
      </div>
    </section>
  );
}

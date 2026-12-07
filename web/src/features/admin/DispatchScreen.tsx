"use client";

/**
 * A3 Orders and dispatch (S3-10.2): orders without a rider, the ones no
 * rider accepted first, and assigning an approved rider of the order's
 * area by hand.
 * UI3-4: a "Needs a rider" card section; each order shows how long it has
 * waited, and the rider picker lists online riders first.
 */
import { Bike, Clock } from "lucide-react";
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
import { ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

import { orderStatus, waited } from "./ui/status";

function OrderRow({ order, riders, now }: { order: DispatchRow; riders: AdminRider[]; now: number }) {
  const assign = useAssignRider();
  const [rider, setRider] = useState("");
  const options = riders
    .filter((r) => r.status === "approved" && r.area === order.area)
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)));
  const status = orderStatus(order.status);

  return (
    <article className="grid gap-3 rounded-card border border-line bg-surface p-4 xl:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 className="text-heading">Order #{order.id}</h3>
          <p className="text-sm text-muted">
            {order.shop_name} → {order.barangay || "customer"} ·{" "}
            <span className="font-bold text-ink tabular-nums">{formatPeso(order.total ?? "0")}</span>
          </p>
        </div>
        {order.needs_dispatch ? (
          <Badge tone="danger" dot>
            No rider accepted
          </Badge>
        ) : (
          <Badge tone={status.tone} dot>
            {status.label}
          </Badge>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-sm font-bold text-warning">
        <Clock aria-hidden="true" className="size-4" />
        Waiting {waited(order.created_at, now)}
      </p>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (rider) assign.mutate({ order: order.id, rider: Number(rider) });
        }}
      >
        <Field label="Rider" className="min-w-0 flex-1">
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
      {options.length === 0 && (
        <p className="text-sm text-muted">No approved rider in this area yet.</p>
      )}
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
  // Read the clock once per render pass for the "Waiting" ages.
  const [now] = useState(() => Date.now());

  if (orders.isPending || riders.isPending) return <LoadingState skeleton />;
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
    <section aria-labelledby="dispatch-heading" className="grid gap-3">
      <h2 id="dispatch-heading" className="flex items-center gap-2 text-heading">
        <Bike aria-hidden="true" className="size-5 text-brand" />
        Needs a rider <span className="text-muted tabular-nums">({orders.data.length})</span>
      </h2>
      {orders.data.length === 0 ? (
        <p role="status" className="rounded-card border border-line bg-surface px-5 py-6 text-muted">
          Every order has a rider.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {orders.data.map((order) => (
            <OrderRow key={order.id} order={order} riders={riders.data} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

/**
 * A3 Orders and dispatch (S3-20.2): orders that need a rider, the order
 * lookup and one order's full timeline (statuses, cash records, offers,
 * audit). Desktop: the list on the left, the timeline beside it.
 */
import { useState } from "react";

import { pickupPhotoUrl, useFindOrders, useOrderTimeline } from "@/api/admin";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { DispatchScreen } from "./DispatchScreen";

function when(value: string): string {
  return new Date(value).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Timeline({ id }: { id: number }) {
  const order = useOrderTimeline(id);
  if (order.isPending) return <LoadingState />;
  if (order.isError) return <ErrorState message="The order could not be loaded." />;
  const data = order.data;
  return (
    <section aria-label={`Order #${data.id}`} className="grid gap-3">
      <Card className="grid gap-1">
        <h2 className="text-xl font-bold">Order #{data.id}</h2>
        <p className="text-muted">
          {data.shop_name} → {data.customer_name}, {data.barangay} ({data.landmark}) ·{" "}
          {data.customer_mobile}
        </p>
        <p>
          Total {formatPeso(data.total ?? "0")} · bill {formatPeso(data.bill ?? "0")} · status{" "}
          <span className="font-bold">{data.status}</span>
        </p>
        {data.cash_issue && <p className="text-danger">Cash problem: {data.cash_issue}</p>}
        {data.has_pickup_photo && (
          <a className="w-fit" href={pickupPhotoUrl(data.id)} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated */}
            <img
              src={pickupPhotoUrl(data.id)}
              alt={`Pickup photo of order ${data.id}`}
              className="h-32 rounded-control border border-line object-cover"
            />
            <span className="text-sm text-brand underline">Proof of pickup</span>
          </a>
        )}
      </Card>
      <Card className="grid gap-2">
        <h3 className="font-bold">Statuses</h3>
        <ol className="grid gap-1 text-sm">
          {data.history.map((row, index) => (
            <li key={index}>
              {when(row.changed_at)} · {row.status}
              {row.reason ? ` · ${row.reason}` : ""}
            </li>
          ))}
        </ol>
        <h3 className="font-bold">Cash</h3>
        {data.cash.length === 0 && <p className="text-sm text-muted">No cash recorded yet.</p>}
        <ol className="grid gap-1 text-sm">
          {data.cash.map((line, index) => (
            <li key={index}>
              {when(line.created_at)} · {line.type} · {line.from_party} → {line.to_party} ·{" "}
              {formatPeso(line.amount)}
            </li>
          ))}
        </ol>
        <h3 className="font-bold">Offers</h3>
        <ol className="grid gap-1 text-sm">
          {data.offers.map((offer, index) => (
            <li key={index}>
              {when(offer.sent_at)} · rider {offer.rider} · {offer.result}
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}

export function OrdersScreen({ initialId = null }: { initialId?: number | null }) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<number | null>(initialId);
  const orders = useFindOrders(q);

  return (
    <div className="grid gap-6">
      <DispatchScreen />
      <div className="grid gap-4 xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
        <div className="grid gap-3">
          <Field label="Find an order">
            <Input
              placeholder="Order number, shop or customer number"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </Field>
          {orders.isPending && <LoadingState />}
          <ul className="grid gap-2">
            {orders.data?.map((order) => (
              <li key={order.id}>
                <button
                  type="button"
                  onClick={() => setSelected(order.id)}
                  className={cn(
                    "w-full rounded-card border border-line bg-surface p-3 text-left hover:bg-canvas",
                    selected === order.id && "border-brand",
                  )}
                >
                  <span className="block font-bold">
                    #{order.id} · {order.shop_name}
                  </span>
                  <span className="text-sm text-muted">
                    {order.status} · {formatPeso(order.total ?? "0")} · {order.customer_mobile}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {selected !== null && <Timeline id={selected} />}
      </div>
    </div>
  );
}

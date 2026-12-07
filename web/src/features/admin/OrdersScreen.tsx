"use client";

/**
 * A3 Orders and dispatch (S3-20.2): orders that need a rider, the order
 * lookup and one order's full timeline (statuses, cash records, offers,
 * audit).
 * UI3-4: one page header; "Needs a rider" first; then master-detail: the
 * search results on the left (status in words), the chosen order on the
 * right with its money summary and a single time-ordered timeline.
 */
import { Banknote, Bike, CircleDot, ClipboardList, Search } from "lucide-react";
import { type ReactNode, useState } from "react";

import { type OrderTimeline, pickupPhotoUrl, useFindOrders, useOrderTimeline } from "@/api/admin";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { DispatchScreen } from "./DispatchScreen";
import { PageHeader } from "./ui/PageHeader";
import { orderStatus, when } from "./ui/status";

type Step = { kind: "status" | "offer" | "cash"; at: string; title: ReactNode; detail?: ReactNode };

/** Statuses, offers and cash records as one list, oldest first. */
function stepsOf(order: OrderTimeline): Step[] {
  const steps: Step[] = [
    ...order.history.map((row) => ({
      kind: "status" as const,
      at: row.changed_at,
      title: orderStatus(row.status).label,
      detail: row.reason || undefined,
    })),
    ...order.offers.map((offer) => ({
      kind: "offer" as const,
      at: offer.sent_at,
      title: `Rider ${offer.rider} ${offer.result}`,
      detail: offer.answered_at ? `Answered ${when(offer.answered_at)}` : "No answer",
    })),
    ...order.cash.map((line) => ({
      kind: "cash" as const,
      at: line.created_at,
      title: (
        <>
          {formatPeso(line.amount)} <code className="font-mono text-xs font-normal text-muted">{line.type}</code>
        </>
      ),
      detail: (
        <>
          {line.from_party} → {line.to_party}
          {line.reason ? ` · ${line.reason}` : ""}
        </>
      ),
    })),
  ];
  return steps.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

const STEP_ICON: Record<Step["kind"], ReactNode> = {
  status: <CircleDot className="size-4" />,
  offer: <Bike className="size-4" />,
  cash: <Banknote className="size-4" />,
};

const STEP_TONE: Record<Step["kind"], string> = {
  status: "bg-brand-soft text-brand-strong",
  offer: "bg-info-soft text-info",
  cash: "bg-warning-soft text-warning",
};

function Money({ order }: { order: OrderTimeline }) {
  const rows: [string, string | undefined][] = [
    ["Items", order.items_total],
    ["Delivery", order.delivery_fee],
    ["Service fee", order.service_fee],
    ["Discount", order.discount && Number(order.discount) > 0 ? `-${order.discount}` : undefined],
    ["Total", order.total],
    ["Cash given", order.bill],
    ["Change", order.change],
  ];
  return (
    <dl role="group" aria-label="Money" className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
      {rows
        .filter(([, value]) => value !== undefined)
        .map(([label, value]) => (
          <div key={label} className="grid gap-0.5">
            <dt className="text-label text-muted">{label}</dt>
            <dd className={cn("tabular-nums", label === "Total" ? "text-heading" : "font-bold")}>
              {formatPeso(value ?? "0")}
            </dd>
          </div>
        ))}
    </dl>
  );
}

function Timeline({ id }: { id: number }) {
  const order = useOrderTimeline(id);
  if (order.isPending) return <LoadingState label="Loading the order…" />;
  if (order.isError) return <ErrorState message="The order could not be loaded." onRetry={() => void order.refetch()} />;
  const data = order.data;
  const status = orderStatus(data.status);
  const steps = stepsOf(data);
  return (
    <section aria-label={`Order #${data.id}`} className="grid overflow-hidden rounded-card border border-line bg-surface">
      <div className="grid gap-4 border-b border-line p-5 xl:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-title">Order #{data.id}</h2>
            <p className="text-muted">
              {data.shop_name} → {data.customer_name || "Customer"}, {data.barangay}
              {data.landmark ? ` (${data.landmark})` : ""} · {data.customer_mobile}
            </p>
          </div>
          <Badge tone={status.tone} dot>
            {status.label}
          </Badge>
        </div>
        {data.cash_issue && (
          <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger">
            Cash problem: {data.cash_issue}
          </p>
        )}
        <Money order={data} />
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
      </div>
      <div className="grid gap-3 p-5 xl:p-6">
        <h3 id={`timeline-${data.id}`} className="text-heading">
          Timeline
        </h3>
        {steps.length === 0 && <p className="text-sm text-muted">Nothing recorded yet.</p>}
        <ol aria-labelledby={`timeline-${data.id}`} className="grid">
          {steps.map((step, index) => (
            <li key={index} data-kind={step.kind} className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-3 pb-4 last:pb-0">
              {index < steps.length - 1 && (
                <span aria-hidden="true" className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-line" />
              )}
              <span aria-hidden="true" className={cn("grid size-8 place-items-center rounded-full", STEP_TONE[step.kind])}>
                {STEP_ICON[step.kind]}
              </span>
              <div className="grid gap-0.5 pt-1 text-sm">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-bold">{step.title}</span>
                  <time dateTime={step.at} className="text-xs text-muted tabular-nums">
                    {when(step.at)}
                  </time>
                </p>
                {step.detail && <p className="text-muted">{step.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function OrdersScreen({ initialId = null }: { initialId?: number | null }) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<number | null>(initialId);
  const orders = useFindOrders(q);

  return (
    <div className="grid gap-8">
      <PageHeader
        title="Orders and dispatch"
        description="Give waiting orders a rider, and look up any order's full history."
      />
      <DispatchScreen />
      <div className="grid gap-4 xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
        <section aria-label="Find orders" className="grid gap-3 rounded-card border border-line bg-surface p-4 xl:sticky xl:top-24">
          <Field label="Find an order">
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input
                type="search"
                className="pl-9"
                placeholder="Order number, shop or customer number"
                value={q}
                onChange={(event) => setQ(event.target.value)}
              />
            </span>
          </Field>
          {orders.isPending && <LoadingState label="Searching…" />}
          {orders.isError && <ErrorState message="Orders could not be loaded." />}
          {orders.data?.length === 0 && <p className="py-4 text-center text-sm text-muted">No orders match.</p>}
          <ul className="-mx-1 grid max-h-[60vh] gap-1 overflow-y-auto px-1">
            {orders.data?.map((order) => {
              const status = orderStatus(order.status);
              const chosen = selected === order.id;
              return (
                <li key={order.id}>
                  <button
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => setSelected(order.id)}
                    className={cn(
                      "grid w-full gap-1 rounded-control border border-transparent px-3 py-2.5 text-left hover:bg-canvas",
                      chosen && "border-brand bg-brand-soft/60 hover:bg-brand-soft/60",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold">
                        #{order.id} · {order.shop_name}
                      </span>
                      <span className="text-sm font-bold tabular-nums">{formatPeso(order.total ?? "0")}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2 text-sm text-muted">
                      <Badge tone={status.tone} dot className="text-xs">
                        {status.label}
                      </Badge>
                      <span className="truncate">{order.customer_mobile}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        {selected !== null ? (
          <Timeline id={selected} />
        ) : (
          <div className="grid justify-items-center gap-2 rounded-card border border-dashed border-field bg-surface/60 px-6 py-16 text-center">
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-canvas text-muted">
              <ClipboardList className="size-6" />
            </span>
            <p className="font-bold">Pick an order to see its timeline.</p>
            <p className="text-sm text-muted">Statuses, offers to riders and cash records, in order.</p>
          </div>
        )}
      </div>
    </div>
  );
}

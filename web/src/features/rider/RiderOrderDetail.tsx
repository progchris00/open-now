"use client";

/**
 * UI39-4: one finished order: status, timeline, money, places (barangay and
 * landmark only; never the customer's name, phone or street), your photos,
 * and a way to tell Openow about a problem.
 */
import { ArrowLeft, Camera, MessageCircle } from "lucide-react";
import Link from "next/link";

import { useRiderOrder } from "@/api/rider";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

import { ORDER_STATUS } from "./RiderOrders";
import { HeroCard, Section, StatusPill } from "./ui";

const TZ = "Asia/Manila";
const STEP: Record<string, string> = {
  new: "Placed",
  accepted: "Shop accepted",
  preparing: "Preparing",
  ready: "Ready for pickup",
  with_rider: "Picked up",
  delivered: "Delivered",
  failed: "Returned to the shop",
  not_collected: "Payment not collected",
  cancelled: "Cancelled",
  rejected: "Rejected",
};
const at = (iso: string) => new Date(iso).toLocaleString("en-PH", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Money({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className={strong ? "font-semibold" : "text-muted"}>{label}</dt>
      <dd className={`r-num ${strong ? "text-lg font-bold text-brand-strong" : "font-semibold"}`}>{formatPeso(value)}</dd>
    </div>
  );
}

export function RiderOrderDetail({ id }: { id: number }) {
  const order = useRiderOrder(id);
  if (order.isPending) return <LoadingState />;
  if (order.isError || !order.data) {
    return <ErrorState message="This order could not be loaded." onRetry={() => void order.refetch()} />;
  }
  const o = order.data;
  const [label, tone] = ORDER_STATUS[o.status] ?? [o.status, "neutral"];
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4">
      <Link href="/rider/orders" className="inline-flex items-center gap-1 justify-self-start text-sm font-semibold text-brand">
        <ArrowLeft aria-hidden="true" className="size-4" /> All orders
      </Link>
      <HeroCard tone={o.status === "delivered" ? "green" : "plain"}>
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h1 className="text-xl leading-tight font-bold">
              Order #{o.id} · {o.shop_name}
            </h1>
            <p className="r-num text-sm text-muted">{at(o.created_at)}</p>
          </div>
          <StatusPill tone={tone}>{label}</StatusPill>
        </div>
      </HeroCard>

      <Section title="Timeline">
        <ol aria-label="Timeline" className="grid gap-0">
          {o.timeline.map((step, index) => (
            <li key={`${step.status}-${index}`} className="relative flex gap-3 pb-3 last:pb-0">
              <span aria-hidden="true" className="relative flex flex-col items-center">
                <span className={`mt-1 size-2.5 rounded-full ${index === o.timeline.length - 1 ? "bg-brand" : "bg-line"}`} />
                {index < o.timeline.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
              </span>
              <span className="flex flex-1 items-baseline justify-between gap-3">
                <span className="font-medium">{STEP[step.status] ?? step.status}</span>
                <span className="r-num text-xs text-muted">{at(step.changed_at)}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Money">
        <dl className="divide-y divide-line">
          <Money label="You paid the shop" value={o.pickup_amount} />
          <Money label={o.payment_method === "online" ? "Collected (paid online, fee only)" : "Collected at the door"} value={o.door_amount} />
          {Number(o.return_fee) > 0 && <Money label="Return fee" value={o.return_fee} />}
          <Money label="Your fee" value={o.fee} strong />
        </dl>
      </Section>

      <Section title="Places">
        <dl className="grid gap-3 text-sm">
          <div className="grid gap-0.5">
            <dt className="text-xs font-medium text-muted">Pick up</dt>
            <dd className="font-semibold">{o.shop_name}</dd>
            <dd className="text-muted">{[o.pickup_barangay, o.pickup_landmark].filter(Boolean).join(" · ")}</dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-xs font-medium text-muted">Drop off</dt>
            <dd className="font-semibold">{o.dropoff_barangay || "—"}</dd>
            {o.dropoff_landmark && <dd className="text-muted">{o.dropoff_landmark}</dd>}
          </div>
        </dl>
      </Section>

      {(o.has_pickup_photo || o.has_delivery_photo) && (
        <Section title="Your photos">
          <div className="flex flex-wrap gap-2">
            {o.has_pickup_photo && (
              <a href={`/api/rider/orders/${o.id}/photo/pickup`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-control border border-line px-3 text-sm font-semibold text-brand">
                <Camera aria-hidden="true" className="size-4" /> Pickup photo
              </a>
            )}
            {o.has_delivery_photo && (
              <a href={`/api/rider/orders/${o.id}/photo/delivery`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-control border border-line px-3 text-sm font-semibold text-brand">
                <Camera aria-hidden="true" className="size-4" /> Delivery photo
              </a>
            )}
          </div>
        </Section>
      )}

      <Link href={`/rider/support/chat?about=${encodeURIComponent(`Order #${id}: `)}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control border border-line bg-surface font-semibold text-brand">
        <MessageCircle aria-hidden="true" className="size-4" />
        Report a problem
      </Link>
    </div>
  );
}

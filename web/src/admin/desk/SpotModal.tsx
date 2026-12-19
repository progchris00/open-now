"use client";

/**
 * UI29: a dot on the Dashboard live map opens here, on the Dashboard, instead
 * of leaving for the Orders page. "Open in Orders" / "Open rider" are there
 * for when the admin wants to work on it.
 */
import Link from "next/link";

import { Phone } from "lucide-react";

import { useAdminRiders, useDispatchList, useOrderTimeline } from "@/api/admin";
import type { components } from "@/api/schema";

import { ago } from "../notifications/shared";
import { STATUS_OPTIONS } from "../orders/filters";
import { AssignRider } from "../orders/OrdersDesk";
import { Badge } from "../ui/badge";
import { adButton } from "../ui/button";
import { Modal } from "../ui/modal";
import { Money } from "../ui/money";
import { ErrorState, Skeleton } from "../ui/states";
import { Can } from "../shell/useRole";

type LiveRider = components["schemas"]["LiveRider"];
export type Spot = { kind: "order"; id: number; shop: string } | { kind: "rider"; id: number };

const statusWord = (s?: string) => STATUS_OPTIONS.find(([v]) => v === s)?.[1] ?? (s ? s.replace(/_/g, " ") : "");

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-ad-muted">{term}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

/** UI31-2: the same Assign rider form as Orders, when this order needs one. */
function Assign({ id }: { id: number }) {
  const dispatch = useDispatchList();
  const riders = useAdminRiders();
  const row = dispatch.data?.find((r) => r.id === id);
  if (!row || !riders.data) return null;
  return <AssignRider order={row} riders={riders.data} />;
}

function OrderBody({ id }: { id: number }) {
  const order = useOrderTimeline(id);
  const link = `/admin/orders?open=order-${id}`;
  const open = (
    <Link href={link} className={adButton({ variant: "primary", size: "sm" })}>
      Open in Orders
    </Link>
  );
  if (order.isPending) return <Skeleton label="Loading the order" lines={5} />;
  if (order.isError)
    return (
      <div className="grid gap-3">
        <ErrorState message="This order could not be loaded." onRetry={() => void order.refetch()} />
        <div>{open}</div>
      </div>
    );
  const o = order.data;
  const drop = [o.street, o.barangay, o.landmark].filter(Boolean).join(", ");
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Badge>{statusWord(o.status)}</Badge>
        <Badge tone={o.rider ? "green" : "amber"}>{o.rider ? "With a rider" : "Needs a rider"}</Badge>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <Row term="Shop">{o.shop_name}</Row>
        <Row term="Customer">{o.customer_name || "—"}</Row>
        {o.customer_mobile && <Row term="Mobile">{o.customer_mobile}</Row>}
        {drop && <Row term="Drop-off">{drop}</Row>}
        <Row term="Area">{o.area_name}</Row>
        <Row term="Total">
          <Money value={o.total} />
          {o.payment_method ? ` · ${o.payment_method.toUpperCase()}` : ""}
          {o.payment_status ? `, ${o.payment_status.replace(/_/g, " ")}` : ""}
        </Row>
      </dl>
      {o.items.length > 0 && (
        <ul className="grid gap-0.5 text-sm">
          {o.items.map((item, i) => (
            <li key={i}>
              {item.quantity} × {item.name}
            </li>
          ))}
        </ul>
      )}
      {o.history.length > 0 && (
        <ol aria-label="Latest changes" className="grid gap-0.5 text-sm text-ad-muted">
          {o.history.slice(-3).map((h, i) => (
            <li key={i}>
              {statusWord(h.status)}, {ago(h.changed_at)}
              {h.by_name ? ` by ${h.by_name}` : ""}
            </li>
          ))}
        </ol>
      )}
      {!o.rider && (
        <Can cap="dispatch">
          <Assign id={id} />
        </Can>
      )}
      <div className="flex flex-wrap gap-2">
        {open}
        {o.customer_mobile && (
          <a href={`tel:${o.customer_mobile}`} className={adButton({ variant: "secondary", size: "sm" })}>
            <Phone aria-hidden="true" className="size-4" /> Call customer
          </a>
        )}
      </div>
    </div>
  );
}

export function SpotModal({ spot, riders, onClose }: { spot: Spot; riders: LiveRider[]; onClose: () => void }) {
  if (spot.kind === "order")
    return (
      <Modal title={`Order #${spot.id}`} subtitle={spot.shop} onClose={onClose}>
        <OrderBody id={spot.id} />
      </Modal>
    );
  const rider = riders.find((r) => r.id === spot.id);
  return (
    <Modal title={rider?.name ?? `Rider #${spot.id}`} onClose={onClose}>
      <div className="grid gap-4 text-sm">
        <p className="text-ad-muted">{rider?.seen_at ? `Last seen ${ago(rider.seen_at)}.` : "Not on the map right now."}</p>
        <div>
          <Link href={`/admin/riders?open=rider-${spot.id}`} className={adButton({ variant: "primary", size: "sm" })}>
            Open rider
          </Link>
        </div>
      </div>
    </Modal>
  );
}

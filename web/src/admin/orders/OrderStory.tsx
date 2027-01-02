"use client";

/**
 * UI9-3 An order's story for the admin: the steps the customer saw (in their
 * words, with Manila times and how long each took), why it ended when it did
 * not reach the door, and the receipt as a thermal slip (print, copy).
 */
import { Copy, Printer } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

import type { OrderTimeline } from "@/api/admin";
import { cn } from "@/lib/cn";

import { Button, IconButton } from "../ui/button";

type History = OrderTimeline["history"][number];

const WORDS: Record<string, string> = {
  new: "Checked out",
  accepted: "Shop accepted",
  preparing: "Preparing",
  ready: "Ready for pickup",
  with_rider: "With rider",
  delivered: "Delivered",
  rejected: "Shop rejected",
  cancelled: "Cancelled",
  failed: "Delivery failed",
  not_collected: "Payment not collected",
};
const ENDED = new Set(["rejected", "cancelled", "failed", "not_collected"]);
const WHO: Record<string, string> = {
  shop: "the shop",
  customer: "the customer",
  rider: "the rider",
  admin: "an admin",
  system: "Openow (automatic)",
};

const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

function minutes(from: string, to: string): string {
  const m = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export type StoryStep = { title: string; at: string; took?: string; undo: boolean; reason: string; tone: "green" | "red" | "muted"; row: History };

export function storySteps(order: OrderTimeline): StoryStep[] {
  return order.history.map((row, i) => {
    const before = order.history[i - 1];
    const word = WORDS[row.status] ?? row.status;
    const title = row.undo ? `Back to ${word}` : row.status === "with_rider" && order.rider_name ? `With rider ${order.rider_name}` : word;
    return {
      title,
      at: row.changed_at,
      took: before ? minutes(before.changed_at, row.changed_at) : undefined,
      undo: row.undo,
      reason: row.reason,
      tone: ENDED.has(row.status) ? "red" : row.undo ? "muted" : "green",
      row,
    };
  });
}

function ReasonBox({ row }: { row: History }) {
  const verb = row.status === "rejected" ? "Rejected" : row.status === "failed" ? "Delivery failed, reported" : row.status === "not_collected" ? "Not collected, reported" : "Cancelled";
  const who = WHO[row.by_role] ?? row.by_role;
  return (
    <section aria-label="Why it ended" className="grid gap-1 rounded-lg border border-ad-red/30 bg-ad-red-soft p-3">
      <p className="font-semibold text-ad-red">
        {verb} by {who}
        {row.by_name ? ` (${row.by_name})` : ""}
      </p>
      <p className="text-sm text-ad-ink">{row.reason || "No reason was given."}</p>
      <p className="ad-num text-xs text-ad-muted">{dateTime(row.changed_at)}</p>
    </section>
  );
}

function Proof({ src, label }: { src: string; label: string }) {
  return (
    <a href={src} target="_blank" rel="noreferrer" className="mt-1.5 block w-fit no-underline">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated proof photo */}
      <img src={src} alt={label} className="h-20 w-28 rounded-md border border-ad-line object-cover" />
    </a>
  );
}

/** UI11-4: the facts that belong to a step, shown right under it. */
function StepFacts({ order, status, first }: { order: OrderTimeline; status: string; first: boolean }) {
  if (!first) return null;
  if (status === "new" && order.discount_card) {
    const card = order.discount_card as { id: number; kind: string; name_on_id: string };
    return (
      <span className="mt-1 flex flex-wrap items-center gap-x-2 rounded-md bg-ad-blue-soft px-2 py-1 text-sm text-ad-ink no-underline">
        {card.kind === "pwd" ? "PWD" : "Senior"} discount · {card.name_on_id}
        {Number(order.discount) > 0 && <span className="ad-num text-ad-muted">−{peso(order.discount)}</span>}
        <a href={`/api/admin/discount-ids/${card.id}/file`} target="_blank" rel="noreferrer" className="font-semibold text-ad-blue hover:underline">
          View ID
        </a>
      </span>
    );
  }
  if (status === "with_rider" && order.has_pickup_photo) {
    return <Proof src={`/api/admin/orders/${order.id}/pickup-photo`} label="Pickup photo" />;
  }
  if (status === "delivered" && order.has_delivery_photo) {
    return <Proof src={`/api/admin/orders/${order.id}/delivery-photo`} label="Delivery photo" />;
  }
  return null;
}

export function CustomerTimeline({ order }: { order: OrderTimeline }) {
  const steps = storySteps(order);
  const ended = [...order.history].reverse().find((r) => ENDED.has(r.status) && !r.undo);
  const first = order.history[0];
  const delivered = order.history.find((r) => r.status === "delivered");
  const last = steps.length - 1;
  return (
    <section aria-labelledby="story" className="grid content-start gap-3">
      <h3 id="story" className="font-bold">
        Timeline
      </h3>
      <ol className="grid gap-0">
        {steps.map((step, i) => (
          <li
            key={`${step.at}-${i}`}
            data-tone={step.tone}
            className={cn("relative grid grid-cols-[18px_minmax(0,1fr)] gap-3 pb-3", step.undo && "line-through decoration-ad-muted")}
          >
            {i < last && <span aria-hidden="true" className="absolute top-4 left-[8px] h-full w-px bg-ad-line" />}
            <span
              aria-hidden="true"
              className={cn(
                "relative mt-1 size-[18px] rounded-full border-4 border-ad-surface",
                step.tone === "red" ? "bg-ad-red" : step.tone === "muted" ? "bg-ad-line" : "bg-ad-green",
                i === last && !ended && order.status !== "delivered" && "motion-safe:animate-pulse",
              )}
            />
            <span className="grid">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className={cn("font-semibold", step.tone === "red" && "text-ad-red")}>{step.title}</span>
                <time dateTime={step.at} className="ad-num text-sm text-ad-muted no-underline">
                  {clock(step.at)}
                  {step.took && <span className="ml-1 text-xs">· {step.took}</span>}
                </time>
              </span>
              {step.reason && !ENDED.has(step.row.status) && <span className="text-sm text-ad-muted">{step.reason}</span>}
              <StepFacts
                order={order}
                status={step.row.status}
                first={!step.undo && order.history.findIndex((r) => r.status === step.row.status && !r.undo) === i}
              />
            </span>
          </li>
        ))}
      </ol>
      {first && delivered && <p className="text-sm font-semibold text-ad-green">{minutes(first.changed_at, delivered.changed_at)} from order to door</p>}
      {ended && <ReasonBox row={ended} />}
    </section>
  );
}

const peso = (v: string | number | null | undefined) =>
  `₱${Number(v ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const masked = (mobile: string) => {
  const m = /^\+63(\d{3})\d{3}(\d{4})$/.exec(mobile);
  return m ? `+63 ${m[1]} ••• ${m[2]}` : mobile;
};

function lines(order: OrderTimeline): [string, string][] {
  const out: [string, string][] = [
    ["Subtotal", peso(order.items_total)],
    ["Delivery fee", peso(order.delivery_fee)],
    ["Service fee", peso(order.service_fee)],
  ];
  if (Number(order.discount) > 0) out.push(["Discount", `−${peso(order.discount)}`]);
  return out;
}

/** Plain text for chat (Copy as text). */
export function receiptText(order: OrderTimeline): string {
  const rows = [
    `Openow · Order #${order.id}`,
    order.shop_name,
    ...order.items.map((i) => `${i.quantity} × ${i.name}  ${peso(i.line_total)}`),
    ...lines(order).map(([k, v]) => `${k}  ${v}`),
    `TOTAL ${peso(order.total)}`,
    order.payment_method === "online"
      ? `Paid online${order.payment_reference ? ` · Ref ${order.payment_reference}` : ""}`
      : `Cash on delivery · Paid ${peso(order.bill)} · Change ${peso(order.change)}`,
  ];
  return rows.join("\n");
}

function Qr({ text }: { text: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(text, { margin: 0, width: 96, errorCorrectionLevel: "M" })
      .then((url) => live && setSrc(url))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [text]);
  // eslint-disable-next-line @next/next/no-img-element -- a data URL made on this page
  return src ? <img src={src} alt="" width={72} height={72} className="size-[72px]" /> : null;
}

export function Receipt({ order }: { order: OrderTimeline }) {
  const [copied, setCopied] = useState(false);
  const delivered = order.status === "delivered";
  const ended = ENDED.has(order.status ?? "");
  const deliveredAt = order.history.find((r) => r.status === "delivered")?.changed_at;
  const link = typeof window === "undefined" ? `/admin/orders?open=order-${order.id}` : `${window.location.origin}/admin/orders?open=order-${order.id}`;
  return (
    // The grey backdrop makes the white slip read as paper inside the white modal.
    <div className="grid content-start gap-3 rounded-xl bg-ad-raised p-4">
      <section
        aria-label="Receipt"
        data-receipt=""
        className={cn("relative mx-auto grid w-full max-w-sm gap-3 bg-white px-5 pt-5 pb-8 text-[#1c1c1c] shadow-md", ended && "opacity-70")}
      >
        <div className="grid justify-items-center gap-1 border-b border-dashed border-[#9a9a9a] pb-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small local logo */}
          <img src="/admin/logo/openow-logo-light.png" alt="Openow" className="h-6 w-auto" />
          <p className="text-sm font-semibold">Official order receipt</p>
          <p className="font-mono text-xs">Order #{order.id}</p>
        </div>
        <div className="grid gap-0.5 font-mono text-xs">
          <p className="font-sans text-sm font-semibold">{order.shop_name}</p>
          <p>{order.shop_barangay}</p>
          {deliveredAt && <p>Delivered {dateTime(deliveredAt)}</p>}
          <p>
            {order.customer_name || "Customer"} · <span>{masked(order.customer_mobile ?? "")}</span>
          </p>
        </div>
        <ul className="grid gap-1.5 border-y border-dashed border-[#9a9a9a] py-3 font-mono text-xs">
          {order.items.map((item) => (
            <li key={item.id} className="grid gap-0.5">
              <span className="flex justify-between gap-3">
                <span>
                  {item.quantity} × {item.name}
                </span>
                <span className="tabular-nums">{peso(item.line_total)}</span>
              </span>
              {item.options.length > 0 && <span className="text-[#5c5c5c]">({item.options.join(", ")})</span>}
              {item.note && <span className="text-[#5c5c5c]">Note: {item.note}</span>}
            </li>
          ))}
        </ul>
        <dl className="grid gap-1 font-mono text-xs">
          {lines(order).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt>{k}</dt>
              <dd className="tabular-nums">{v}</dd>
            </div>
          ))}
          <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-[#1c1c1c] pt-2 font-sans">
            <dt className="font-bold">Total</dt>
            <dd className="text-lg font-bold tabular-nums">{peso(order.total)}</dd>
          </div>
        </dl>
        <div className="grid gap-0.5 font-mono text-xs">
          {order.payment_method === "online" ? (
            <p>Paid online{order.payment_reference ? ` · Ref ${order.payment_reference}` : ""}</p>
          ) : (
            <p>
              Cash on delivery · Paid {peso(order.bill)} · Change {peso(order.change)}
            </p>
          )}
          {order.rider_name && <p>Rider: {order.rider_name}</p>}
        </div>
        <div className="flex items-end justify-between gap-3">
          <p className="text-xs text-[#5c5c5c]">Thank you for ordering local.</p>
          <Qr text={link} />
        </div>
        {!delivered && !ended && (
          <p className="rounded bg-[#fff4d6] px-2 py-1 text-center text-xs font-semibold text-[#7a5300]">
            Estimate · the receipt is issued on delivery
          </p>
        )}
        {ended && (
          <p
            aria-hidden="false"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-12 text-center text-xl font-black tracking-wider text-[#b42318]/70"
          >
            CANCELLED · not charged
          </p>
        )}
      </section>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer aria-hidden="true" className="size-4" /> Print
        </Button>
        <IconButton
          label="Copy as text"
          className="border border-ad-line"
          onClick={() => {
            void navigator.clipboard?.writeText(receiptText(order)).then(() => setCopied(true));
          }}
        >
          <Copy aria-hidden="true" className="size-4" />
        </IconButton>
        {copied && (
          <span role="status" className="self-center text-xs text-ad-green">
            Copied
          </span>
        )}
      </div>
    </div>
  );
}

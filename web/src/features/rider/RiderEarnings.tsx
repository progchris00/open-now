"use client";

/**
 * R3 Earnings: what the rider earned today, this week and this month
 * (delivery fees and return fees), the cash on hand now, and the delivered
 * orders this month.
 */
import { Banknote, ReceiptText } from "lucide-react";
import { useState } from "react";

import { useRiderEarnings } from "@/api/rider";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { EmptyState } from "./ui";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const PERIODS = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
] as const;
type PeriodKey = (typeof PERIODS)[number][0];

const count = (n: number) => `${n} ${n === 1 ? "delivery" : "deliveries"}`;

export function RiderEarnings() {
  const earnings = useRiderEarnings();
  const [pick, setPick] = useState<PeriodKey>("today");
  if (earnings.isPending) return <LoadingState />;
  if (earnings.isError) {
    return (
      <ErrorState message="Earnings could not be loaded." onRetry={() => void earnings.refetch()} />
    );
  }
  const data = earnings.data;
  const [, pickLabel] = PERIODS.find(([key]) => key === pick) ?? PERIODS[0];
  const chosen = data[pick];
  const average = chosen.deliveries > 0 ? Number(chosen.fees) / chosen.deliveries : 0;

  return (
    <div className="grid gap-4 xl:max-w-4xl">
      <h1 className="text-2xl font-bold">Earnings</h1>

      {/* UI38-4: a period switch picks the big figure; the others stay as small tiles. */}
      <div role="radiogroup" aria-label="Period" className="grid grid-cols-3 gap-1 rounded-control bg-surface p-1 ring-1 ring-line">
        {PERIODS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={pick === key}
            onClick={() => setPick(key)}
            className={cn(
              "min-h-11 rounded-[0.6rem] px-2 text-sm font-semibold text-muted",
              pick === key && "bg-brand text-on-fill shadow-raised",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <section aria-label={pickLabel} className="grid gap-1 rounded-card border border-brand/25 bg-brand-soft/60 p-5 shadow-raised">
        <span className="text-sm font-medium text-muted">{pickLabel}</span>
        <span className="r-num r-display text-4xl leading-tight font-bold">{formatPeso(chosen.fees)}</span>
        <span className="flex flex-wrap gap-x-3 text-sm text-muted">
          <span>{count(chosen.deliveries)}</span>
          {chosen.deliveries > 0 && <span className="r-num">{formatPeso(average.toFixed(2))} per delivery</span>}
        </span>
        {Number(chosen.return_fees) > 0 && (
          <span className="text-sm text-muted">Return fees {formatPeso(chosen.return_fees)}</span>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        {PERIODS.filter(([key]) => key !== pick).map(([key, label]) => (
          <section key={key} aria-label={label} className="grid gap-0.5 rounded-card border border-line bg-surface p-4">
            <span className="text-xs font-medium text-muted">{label}</span>
            <span className="r-num text-xl font-bold whitespace-nowrap">{formatPeso(data[key].fees)}</span>
            <span className="text-xs text-muted">{count(data[key].deliveries)}</span>
          </section>
        ))}
      </div>

      <section aria-label="Cash on hand" className="flex items-center gap-4 rounded-card border border-line bg-surface p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-canvas text-brand">
          <Banknote aria-hidden="true" className="size-5" />
        </span>
        <div className="grid min-w-0">
          <span className="text-xs font-medium text-muted">Cash on hand now</span>
          <span className="r-num text-xl font-bold">{formatPeso(data.cash_on_hand)}</span>
          <span className="text-xs text-muted">Yours: no end-of-day handover.</span>
        </div>
      </section>

      <section aria-label="Delivered orders" className="grid gap-2">
        <h2 className="font-semibold">Delivered this month</h2>
        {data.orders.length === 0 ? (
          <EmptyState
            icon={<ReceiptText aria-hidden="true" className="size-6" />}
            title="No deliveries yet this month."
            hint="Each delivery you finish shows here with your fee."
          />
        ) : (
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Shop</th>
                  <th className="px-4 py-2.5 text-right font-medium">Your fee</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order.id} className="border-t border-line">
                    <td className="r-num px-4 py-3 whitespace-nowrap text-muted">{when(order.delivered_at)}</td>
                    <td className="px-4 py-3 font-medium">{order.shop_name}</td>
                    <td className="r-num px-4 py-3 text-right font-bold whitespace-nowrap">{formatPeso(order.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

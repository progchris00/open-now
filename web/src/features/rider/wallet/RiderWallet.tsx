"use client";

/**
 * UI41-3: Wallet, the rider's money in one place. It leads with the cash
 * they carry, measured against the settle level Openow set (amber when it
 * is time to bring it to the office). Then earnings for the chosen period,
 * every period side by side, and this month's deliveries.
 */
import { ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useRiderEarnings, useRiderMe } from "@/api/rider";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { Freshness } from "../kit/Freshness";
import { Readout, RiderPage } from "../kit/layout";
import { EmptyState } from "../ui";
import { WeekChart } from "./WeekChart";

const PERIODS = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
] as const;
type PeriodKey = (typeof PERIODS)[number][0];

const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const count = (n: number) => `${n} ${n === 1 ? "delivery" : "deliveries"}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function CashOnHand({ cash, alert }: { cash: number; alert: number }) {
  const settle = alert > 0 && cash >= alert;
  const share = alert > 0 ? Math.min(1, cash / alert) : 0;
  return (
    <section
      aria-labelledby="cash-heading"
      className={cn("grid gap-4 rounded-card p-5", settle ? "bg-sodium text-on-sodium" : "bg-surface")}
    >
      <div className="grid gap-1">
        <h2 id="cash-heading" className={cn("text-sm font-semibold", settle ? "text-on-sodium" : "text-muted")}>
          Cash on hand
        </h2>
        <p className="r-num text-hero">{formatPeso(cash.toFixed(2))}</p>
      </div>
      {alert > 0 && (
        <div className="grid gap-1.5">
          <div
            role="meter"
            aria-label="Cash compared with the settle level"
            aria-valuemin={0}
            aria-valuemax={alert}
            aria-valuenow={cash}
            aria-valuetext={`${formatPeso(cash.toFixed(2))} of ${formatPeso(alert.toFixed(2))}`}
            className={cn("h-2.5 overflow-hidden rounded-full", settle ? "bg-on-sodium/15" : "bg-canvas")}
          >
            {/* The fill width is one of 21 steps, so no inline style is needed. */}
            <div className={cn("h-full rounded-full", settle ? "bg-on-sodium" : "bg-sodium", FILL[Math.round(share * 20)])} />
          </div>
          <p className={cn("r-num text-sm", settle ? "font-semibold" : "text-muted")}>
            Settle level {formatPeso(alert.toFixed(2))}
          </p>
        </div>
      )}
      {settle ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[1.0625rem] font-bold">Settle at the Openow office soon</p>
          <Link href="/rider/support" className="inline-flex min-h-12 items-center rounded-full bg-on-sodium px-5 font-bold text-sodium">
            Message Openow
          </Link>
        </div>
      ) : (
        <p className="text-muted">Openow texts you when it&apos;s time to settle at the office.</p>
      )}
    </section>
  );
}

const FILL = [
  "w-0", "w-[5%]", "w-[10%]", "w-[15%]", "w-[20%]", "w-[25%]", "w-[30%]", "w-[35%]", "w-[40%]", "w-[45%]", "w-[50%]",
  "w-[55%]", "w-[60%]", "w-[65%]", "w-[70%]", "w-[75%]", "w-[80%]", "w-[85%]", "w-[90%]", "w-[95%]", "w-full",
];

export function RiderWallet() {
  const earnings = useRiderEarnings();
  const me = useRiderMe();
  const [pick, setPick] = useState<PeriodKey>("today");
  if (earnings.isPending) return <LoadingState />;
  if (earnings.isError || !earnings.data) {
    return <ErrorState message="Your wallet could not be loaded." onRetry={() => void earnings.refetch()} />;
  }
  const data = earnings.data;
  const chosen = data[pick];
  const average = chosen.deliveries > 0 ? Number(chosen.fees) / chosen.deliveries : 0;
  const alert = Number(me.data?.cash_alert ?? 0);

  const periods = (
    // UI83: three tiles in a row when there is room; a list on narrow phones.
    <section aria-labelledby="all-periods" className="@container grid gap-3 rounded-card bg-surface p-5">
      <h2 id="all-periods" className="text-lg font-bold">
        All periods
      </h2>
      <dl className="grid @[32rem]:grid-cols-3 @[32rem]:divide-x @[32rem]:divide-line">
        {PERIODS.map(([key, label]) => (
          <div
            key={key}
            className="flex items-baseline justify-between gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 @[32rem]:flex-col-reverse @[32rem]:justify-end @[32rem]:gap-1 @[32rem]:border-t-0 @[32rem]:px-4 @[32rem]:py-0 @[32rem]:first:pl-0"
          >
            <dt className="grid">
              <span className="font-semibold">{label}</span>
              <span className="text-sm text-muted">{count(data[key].deliveries)}</span>
            </dt>
            <dd className="r-num text-[1.0625rem] font-extrabold">{formatPeso(data[key].fees)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <RiderPage>
      <h1 className="text-readout">Wallet</h1>
      <Freshness updatedAt={earnings.dataUpdatedAt} />
      {/* UI83: cash and earnings side by side on wide screens; all periods under them. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2 xl:items-stretch">
        <CashOnHand cash={Number(data.cash_on_hand)} alert={alert} />

        <section aria-labelledby="earnings-heading" className="grid gap-4 rounded-card bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="earnings-heading" className="text-lg font-bold">
              Earnings
            </h2>
            <div role="radiogroup" aria-label="Period" className="grid w-full grid-cols-3 gap-1 rounded-full bg-canvas p-1 sm:w-auto">
              {PERIODS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={pick === key}
                  onClick={() => setPick(key)}
                  className={cn(
                    "min-h-12 rounded-full px-1.5 text-[0.8125rem] font-bold whitespace-nowrap sm:px-3 sm:text-sm",
                    pick === key ? "bg-brand text-on-fill" : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Readout label={PERIODS.find(([key]) => key === pick)?.[1] ?? "Today"} value={formatPeso(chosen.fees)} size="lg" tone="brand" />
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
            <span className="font-semibold">{count(chosen.deliveries)}</span>
            {chosen.deliveries > 0 && <span className="r-num text-muted">{`${formatPeso(average.toFixed(2))} a delivery`}</span>}
          </div>
          {Number(chosen.return_fees) > 0 && <p className="text-sm text-muted">{`Includes ${formatPeso(chosen.return_fees)} in return fees`}</p>}
        </section>
      </div>

      {/* UI84-5: this week by day, then every period. */}
      {data.days.length > 0 && <WeekChart days={data.days} today={manilaToday()} />}

      {periods}

      <section aria-labelledby="delivered-heading" className="grid gap-3">
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 id="delivered-heading" className="text-lg font-bold">
            Delivered this month
          </h2>
          <Link href="/rider/orders" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            See all orders
          </Link>
        </div>
        {data.orders.length === 0 ? (
          <EmptyState
            icon={<ReceiptText aria-hidden="true" className="size-6" />}
            title="No deliveries yet this month."
            hint="Each delivery you finish shows here with your fee."
          />
        ) : (
          <ul className="m-stagger grid overflow-hidden rounded-card bg-surface">
            {data.orders.map((order) => (
              <li key={order.id} className="border-t border-line first:border-t-0">
                <Link href={`/rider/orders/${order.id}`} className="flex min-h-16 items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-canvas active:bg-brand-soft/50">
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate font-semibold">{order.shop_name}</span>
                    <span className="r-num text-sm text-muted">{when(order.delivered_at)}</span>
                  </span>
                  <span className="r-num font-extrabold">{formatPeso(order.fee)}</span>
                  <ChevronRight aria-hidden="true" className="size-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </RiderPage>
  );
}

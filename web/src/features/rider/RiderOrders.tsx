"use client";

/**
 * UI39-4: the rider's order history. Filters (status, when, payment, search)
 * run on the server and stay in the address, so Back keeps them. A summary
 * of the filtered set, then cards grouped by day; each opens the order.
 */
import { ChevronRight, ReceiptText, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useState } from "react";

import { type HistoryFilter, useRiderOrders } from "@/api/rider";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { Freshness } from "./kit/Freshness";
import { RiderPage } from "./kit/layout";
import { EmptyState, StatusPill } from "./ui";

const TZ = "Asia/Manila";
const STATUS = [
  ["", "All"],
  ["delivered", "Delivered"],
  ["returned", "Returned"],
] as const;
const WHEN = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["3m", "Last 3 months"],
] as const;
const PAYMENT = [
  ["", "Any payment"],
  ["cash", "Cash"],
  ["online", "Online"],
] as const;
type When = (typeof WHEN)[number][0];

export const ORDER_STATUS: Record<string, [string, "green" | "amber" | "red" | "neutral"]> = {
  delivered: ["Delivered", "green"],
  failed: ["Returned", "amber"],
  not_collected: ["Not collected", "red"],
};

const iso = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** The start date for a preset, in Manila (end is today). */
export function startOf(when: When, now = new Date()): string {
  const today = new Date(`${iso(now)}T00:00:00`);
  if (when === "today") return iso(today);
  if (when === "week") {
    const back = (today.getDay() + 6) % 7; // Monday
    return iso(new Date(today.getTime() - back * 86_400_000));
  }
  if (when === "3m") return iso(new Date(today.getTime() - 92 * 86_400_000));
  return `${iso(today).slice(0, 8)}01`;
}

const dayLabel = (at: string) => new Date(at).toLocaleDateString("en-PH", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" });
const timeLabel = (at: string) => new Date(at).toLocaleTimeString("en-PH", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5">
      {options.map(([key, text]) => (
        <button
          key={text}
          type="button"
          role="radio"
          aria-checked={value === key}
          onClick={() => onChange(key)}
          className={cn(
            "min-h-12 shrink-0 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap",
            value === key ? "border-brand bg-brand text-on-fill" : "border-line bg-surface text-muted",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function RiderOrders() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const pick = <T extends string>(key: string, allowed: readonly (readonly [T, string])[], fallback: T): T => {
    const raw = params.get(key) ?? "";
    return (allowed.some(([k]) => k === raw) ? raw : fallback) as T;
  };
  const [status, setStatus] = useState(pick("status", STATUS, ""));
  const [when, setWhen] = useState<When>(pick("when", WHEN, "month"));
  const [payment, setPayment] = useState(pick("payment", PAYMENT, ""));
  const [q, setQ] = useState(params.get("q") ?? "");
  const search = useDeferredValue(q.trim());

  const sync = (next: Record<string, string>) => {
    const all = { status, when, payment, q, ...next };
    const out = new URLSearchParams();
    for (const [key, value] of Object.entries(all)) if (value && !(key === "when" && value === "month")) out.set(key, value);
    const query = out.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const filter: HistoryFilter = {
    ...(status ? { status } : {}),
    ...(payment ? { payment } : {}),
    ...(search ? { q: search } : {}),
    start: startOf(when),
  };
  const list = useRiderOrders(filter);
  const rows = list.data?.pages.flatMap((page) => page.results) ?? [];
  const totals = list.data?.pages[0]?.totals;
  const filtered = Boolean(status || payment || search || when !== "month");

  const groups = new Map<string, typeof rows>();
  for (const row of rows) groups.set(dayLabel(row.created_at), [...(groups.get(dayLabel(row.created_at)) ?? []), row]);

  const clear = () => {
    setStatus("");
    setWhen("month");
    setPayment("");
    setQ("");
    router.replace(pathname, { scroll: false });
  };

  // UI83: the total sits in the title row (right on wide screens), not in a side column.
  const summary = totals ? (
    <section aria-labelledby="orders-total" aria-live="polite" className="grid gap-0.5 sm:text-right">
      <h2 id="orders-total" className="text-sm font-semibold text-muted">
        {filtered ? "These orders" : "This month"}
      </h2>
      <p className="r-num text-[1.625rem] leading-tight font-extrabold whitespace-nowrap text-brand-strong night:text-brand">{formatPeso(totals.fees)}</p>
      <p className="text-sm font-semibold">{`earned from ${totals.orders} ${totals.orders === 1 ? "order" : "orders"}`}</p>
    </section>
  ) : null;

  return (
    <RiderPage>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="grid gap-1">
          <h1 className="text-readout">Orders</h1>
          <Freshness updatedAt={list.dataUpdatedAt} />
        </div>
        {summary}
      </div>

      <div className="grid gap-2.5">
        <label className="flex min-h-12 items-center gap-2 rounded-full border border-field bg-surface px-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-focus">
          <Search aria-hidden="true" className="size-5 text-muted" />
          <span className="sr-only">Search shop or order number</span>
          <input
            type="search"
            aria-label="Search shop or order number"
            placeholder="Shop or order #"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              sync({ q: e.target.value });
            }}
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
        {/* UI83: the three filter groups share one wrapping row on wide screens. */}
        <div className="grid gap-2.5 xl:flex xl:flex-wrap xl:items-center xl:gap-x-6">
          <Chips label="Status" options={STATUS} value={status} onChange={(v) => (setStatus(v), sync({ status: v }))} />
          <Chips label="When" options={WHEN} value={when} onChange={(v) => (setWhen(v), sync({ when: v }))} />
          <Chips label="Payment" options={PAYMENT} value={payment} onChange={(v) => (setPayment(v), sync({ payment: v }))} />
        </div>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message="Orders could not be loaded. You may be offline." onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ReceiptText aria-hidden="true" className="size-6" />}
          title={filtered ? "No orders match these filters." : "No orders yet this month."}
          hint={filtered ? "Try another date or clear the filters." : "Finished deliveries show here."}
          action={
            filtered ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        [...groups].map(([day, items]) => (
          <section key={day} aria-label={day} className="grid gap-2">
            <h2 className="px-1 text-sm font-bold text-muted">{day}</h2>
            <ul className="m-stagger grid divide-y divide-line overflow-hidden rounded-card bg-surface">
              {items.map((row) => {
                const [label, tone] = ORDER_STATUS[row.status] ?? [row.status, "neutral"];
                return (
                  <li key={row.id}>
                    <Link href={`/rider/orders/${row.id}`} className="flex min-h-20 items-center gap-3 px-5 py-4 transition-colors duration-150 hover:bg-canvas active:bg-brand-soft/50">
                      <div className="grid min-w-0 flex-1 gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">{row.shop_name}</span>
                          <span className="r-num shrink-0 text-[1.0625rem] font-extrabold">{formatPeso(row.fee)}</span>
                        </div>
                        <p className="truncate text-sm text-muted">
                          {row.pickup_barangay || "Shop"} → {row.dropoff_barangay || "Customer"}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                          <StatusPill tone={tone}>{label}</StatusPill>
                          <span className="r-num">{timeLabel(row.created_at)}</span>
                          <span>{row.payment_method === "online" ? "Paid online" : "Cash"}</span>
                          <span className="ml-auto">#{row.id}</span>
                        </div>
                      </div>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      {list.hasNextPage && (
        <Button variant="secondary" className="justify-self-center" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          Load more
        </Button>
      )}
    </RiderPage>
  );
}

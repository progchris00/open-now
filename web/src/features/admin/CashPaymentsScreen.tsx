"use client";

/**
 * AD2 Cash & payments: the admin's daily money check, in four tabs.
 *
 * 1. Cash problems (A5, unchanged).
 * 2. Online payments that need an admin: checks past their deadline,
 *    "not received" claims and refunds due.
 * 3. Returns: failed deliveries the shop hasn't taken back yet.
 * 4. Day totals from the cash records, added up on the server.
 *
 * A report, not a wallet: Openow holds no customer money.
 */
import Link from "next/link";
import { useState } from "react";

import { useMoneyPayments, useMoneyReturns, useMoneyTotals } from "@/api/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { MoneyScreen } from "./MoneyScreen";

const TABS = [
  ["cash", "Cash problems"],
  ["payments", "Online payments"],
  ["returns", "Returns"],
  ["totals", "Day totals"],
] as const;
type Tab = (typeof TABS)[number][0];

const PROBLEM = {
  late_check: { label: "Shop hasn't checked", tone: "warning" },
  not_received: { label: "Shop says not received", tone: "danger" },
  refund_due: { label: "Refund due", tone: "danger" },
} as const;

const when = (value: string) =>
  new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

function Pager({ page, next, onPage }: { page: number; next: number | null; onPage: (page: number) => void }) {
  if (page === 1 && next === null) return null;
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}>
        Newer
      </Button>
      <span className="text-sm text-muted">Page {page}</span>
      <Button variant="secondary" size="sm" disabled={next === null} onClick={() => next && onPage(next)}>
        Older
      </Button>
    </div>
  );
}

function PaymentsTab() {
  const [page, setPage] = useState(1);
  const rows = useMoneyPayments(page);
  if (rows.isPending) return <LoadingState label="Loading payments…" />;
  if (rows.isError) {
    return <ErrorState message="Payments could not be loaded." onRetry={() => void rows.refetch()} />;
  }
  if (rows.data.results.length === 0) return <EmptyState title="No online payment needs you." />;
  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {rows.data.results.map((row) => {
          const problem = PROBLEM[row.problem];
          return (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-3">
              <div className="grid">
                <span className="font-bold">
                  Order #{row.id} · {row.shop_name}
                </span>
                <span className="text-sm text-muted">
                  {formatPeso(row.total)} · {when(row.created_at)}
                  {row.problem === "refund_due" && row.refund_due_at && ` · refund by ${when(row.refund_due_at)}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={problem.tone}>{problem.label}</Badge>
                <Link className="text-sm font-bold text-brand underline" href={`/admin/orders?id=${row.id}`}>
                  Open order
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      <Pager page={page} next={rows.data.next_page} onPage={setPage} />
    </div>
  );
}

function ReturnsTab() {
  const [page, setPage] = useState(1);
  const rows = useMoneyReturns(page);
  if (rows.isPending) return <LoadingState label="Loading returns…" />;
  if (rows.isError) {
    return <ErrorState message="Returns could not be loaded." onRetry={() => void rows.refetch()} />;
  }
  if (rows.data.results.length === 0) return <EmptyState title="No items waiting to go back to a shop." />;
  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {rows.data.results.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-3">
            <div className="grid">
              <span className="font-bold">
                Order #{row.id} · {row.shop_name}
              </span>
              <span className="text-sm text-muted">
                Items {formatPeso(row.items_total)} · failed {when(row.created_at)}
              </span>
            </div>
            <span className="text-sm">Return fee {formatPeso(row.return_fee)}</span>
          </li>
        ))}
      </ul>
      <Pager page={page} next={rows.data.next_page} onPage={setPage} />
    </div>
  );
}

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

function TotalsTab() {
  const [date, setDate] = useState(today);
  const totals = useMoneyTotals(date);
  const tiles: [string, "cash_collected" | "paid_to_shops" | "delivery_fees" | "return_fees" | "openow_fees"][] = [
    ["Cash collected by riders", "cash_collected"],
    ["Paid to shops", "paid_to_shops"],
    ["Delivery fees", "delivery_fees"],
    ["Return fees", "return_fees"],
    ["Openow fees", "openow_fees"],
  ];
  return (
    <div className="grid gap-3">
      <Field label="Day">
        <Input type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value || today())} />
      </Field>
      {totals.isPending && <LoadingState label="Adding up…" />}
      {totals.isError && (
        <ErrorState message="Totals could not be loaded." onRetry={() => void totals.refetch()} />
      )}
      {totals.data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {tiles.map(([label, key]) => (
              <div key={key} className="rounded-card border border-line bg-surface p-4">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold">{formatPeso(totals.data[key])}</dd>
              </div>
            ))}
            <div className="rounded-card border border-line bg-surface p-4">
              <dt className="text-sm text-muted">Delivered orders</dt>
              <dd className="text-2xl font-bold">{totals.data.delivered_orders}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted">
            From the cash records of the day. Openow holds no customer money; this is a report only.
          </p>
        </>
      )}
    </div>
  );
}

export function CashPaymentsScreen() {
  const [tab, setTab] = useState<Tab>("cash");
  return (
    <section aria-labelledby="cash-payments-heading" className="grid gap-4">
      <h1 id="cash-payments-heading" className="text-2xl font-bold">
        Cash &amp; payments
      </h1>
      <div role="tablist" aria-label="Money views" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-bold",
              tab === value ? "border-brand bg-brand text-surface" : "border-line bg-surface",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={TABS.find(([value]) => value === tab)![1]}>
        {tab === "cash" && <MoneyScreen />}
        {tab === "payments" && <PaymentsTab />}
        {tab === "returns" && <ReturnsTab />}
        {tab === "totals" && <TotalsTab />}
      </div>
    </section>
  );
}

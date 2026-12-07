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
 *
 * UI3-6: one page header; each tab shows how many wait in it; lists sit in
 * one card with hairlines; day totals are figure tiles.
 */
import Link from "next/link";
import { useState } from "react";

import { useCashCases, useMoneyPayments, useMoneyReturns, useMoneyTotals } from "@/api/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { MoneyScreen } from "./MoneyScreen";
import { PageHeader } from "./ui/PageHeader";
import { StatTile } from "./ui/StatTile";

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
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {rows.data.results.map((row) => {
          const problem = PROBLEM[row.problem];
          return (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="grid gap-0.5">
                <span className="font-bold">
                  Order #{row.id} · {row.shop_name}
                </span>
                <span className="text-sm text-muted">
                  {formatPeso(row.total)} · {when(row.created_at)}
                  {row.problem === "refund_due" && row.refund_due_at && ` · refund by ${when(row.refund_due_at)}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={problem.tone} dot>
                  {problem.label}
                </Badge>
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
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {rows.data.results.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="grid gap-0.5">
              <span className="font-bold">
                Order #{row.id} · {row.shop_name}
              </span>
              <span className="text-sm text-muted">
                Items {formatPeso(row.items_total)} · failed {when(row.created_at)}
              </span>
            </div>
            <span className="text-sm font-bold tabular-nums">Return fee {formatPeso(row.return_fee)}</span>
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
      <Field label="Day" className="max-w-xs">
        <Input type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value || today())} />
      </Field>
      {totals.isPending && <LoadingState label="Adding up…" />}
      {totals.isError && (
        <ErrorState message="Totals could not be loaded." onRetry={() => void totals.refetch()} />
      )}
      {totals.data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {tiles.map(([label, key]) => (
              <StatTile key={key} label={label} value={formatPeso(totals.data[key])} />
            ))}
            <StatTile label="Delivered orders" value={totals.data.delivered_orders} />
          </div>
          <p className="text-sm text-muted">
            From the cash records of the day. Openow holds no customer money; this is a report only.
          </p>
        </>
      )}
    </div>
  );
}

function TabCount({ tab }: { tab: Tab }) {
  const cases = useCashCases();
  const payments = useMoneyPayments(1);
  const returns = useMoneyReturns(1);
  let count: string | null = null;
  if (tab === "cash" && cases.data) count = String(cases.data.length);
  if (tab === "payments" && payments.data)
    count = `${payments.data.results.length}${payments.data.next_page ? "+" : ""}`;
  if (tab === "returns" && returns.data)
    count = `${returns.data.results.length}${returns.data.next_page ? "+" : ""}`;
  if (count === null) return null;
  // The list itself says how many; the count is a visual hint on the tab.
  return (
    <span
      aria-hidden="true"
      className={cn(
        "rounded-full px-1.5 text-xs tabular-nums",
        count === "0" ? "bg-canvas text-muted" : "bg-warning-soft text-warning",
      )}
    >
      {count}
    </span>
  );
}

export function CashPaymentsScreen() {
  const [tab, setTab] = useState<Tab>("cash");
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Cash & payments"
        description="The daily money check: cash problems, online payments that need you, returns and the day's totals."
      >
        <div role="tablist" aria-label="Money views" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {TABS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-bold",
                tab === value ? "border-brand bg-brand text-on-fill" : "border-line bg-surface hover:bg-canvas",
              )}
            >
              {label}
              <TabCount tab={value} />
            </button>
          ))}
        </div>
      </PageHeader>
      <div role="tabpanel" aria-label={TABS.find(([value]) => value === tab)![1]}>
        {tab === "cash" && <MoneyScreen />}
        {tab === "payments" && <PaymentsTab />}
        {tab === "returns" && <ReturnsTab />}
        {tab === "totals" && <TotalsTab />}
      </div>
    </div>
  );
}

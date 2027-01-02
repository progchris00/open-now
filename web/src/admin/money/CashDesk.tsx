"use client";

/**
 * UI4-7 Cash & payments: the daily money check. Lists (in the URL): Cash
 * problems, Online payments, Returns, Day totals. UI22-1: tiles on top, the
 * lists as a Show list on the left (true counts), search above the list. A cash problem opens in
 * the drawer (?open=case-41) with the order's cash records and the
 * decision: a note, and an optional correcting record (never an edit).
 * Totals come from the server only; nothing is added up here.
 */
import { ArrowLeftRight, CalendarDays, CreditCard, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  type CashCase,
  useCashCases,
  useDecideCashCase,
  useMoneyPayments,
  useMoneyReturns,
  useMoneySummary,
  useMoneyTotals,
  usePageView,
  pickTiles,
} from "@/api/admin";
import { errorMessage } from "@/api/client";

import { useOpenParam } from "../shell/useOpen";
import { Badge, type Tone } from "../ui/badge";
import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { Field, Input, Select, Textarea } from "../ui/field";
import { DateInput } from "@/components/ui/date-input";
import { DateRangeInput } from "@/components/ui/date-range-input";
import { Money } from "../ui/money";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { Can } from "../shell/useRole";

type Tab = "cash" | "payments" | "returns" | "totals";

const PROBLEM: Record<string, [string, Tone]> = {
  late_check: ["Shop hasn't checked", "amber"],
  not_received: ["Shop says not received", "red"],
  refund_due: ["Refund due", "red"],
};

export const PARTIES = ["customer", "rider", "shop", "platform", "coordinator"];

const when = (value: string) => new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

type Dates = { from: string; to: string };
const manilaDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));
/** UI49: was this placed inside the chosen Manila days? Empty ends are open. */
export function inDates(iso: string, from: string, to: string): boolean {
  const day = manilaDay(iso);
  return (!from || day >= from) && (!to || day <= to);
}

export function localToday(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function caseKey(open: string | null): number | null {
  const match = open?.match(/^case-(\d+)$/);
  return match ? Number(match[1]) : null;
}

function Pager({ page, next, onPage }: { page: number; next: number | null; onPage: (page: number) => void }) {
  if (page === 1 && next === null) return null;
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}>
        Newer
      </Button>
      <span className="ad-num text-sm text-ad-muted">Page {page}</span>
      <Button variant="secondary" size="sm" disabled={next === null} onClick={() => next && onPage(next)}>
        Older
      </Button>
    </div>
  );
}

function CaseDecision({ item, onDone }: { item: CashCase; onDone: () => void }) {
  const decide = useDecideCashCase();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [correct, setCorrect] = useState(false);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState("rider");
  const [to, setTo] = useState("shop");
  const amountOk = !correct || (Number(amount) > 0 && /^\d+(\.\d{1,2})?$/.test(amount.trim()));
  const partiesOk = !correct || from !== to;

  return (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (decide.isPending || !amountOk || !partiesOk) return;
        const correction = correct ? { amount: Number(amount).toFixed(2), from_party: from, to_party: to } : undefined;
        const answer = await confirm({
          title: `Close the cash problem on order #${item.id}?`,
          confirmLabel: "Close the case",
          body: correction
            ? `A correcting record of ₱${correction.amount} from ${from} to ${to} is added. Records are never edited.`
            : "No money record is added.",
        });
        if (!answer.ok) return;
        decide.mutate(
          { id: item.id, note: note.trim(), correction },
          {
            onSuccess: () => {
              toast(`Case on order #${item.id} closed`);
              onDone();
            },
          },
        );
      }}
    >
      <Field label="Decision note" hint="What you found and decided.">
        <Textarea required rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <label className="flex min-h-9 items-center gap-2">
        <input type="checkbox" checked={correct} onChange={(e) => setCorrect(e.target.checked)} />
        Add a correcting record
      </label>
      {correct && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Amount (₱)" error={amount && !amountOk ? "A peso amount above zero, like 120 or 120.50." : null}>
            <Input inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="From">
            <Select value={from} onChange={(e) => setFrom(e.target.value)}>
              {PARTIES.map((party) => (
                <option key={party}>{party}</option>
              ))}
            </Select>
          </Field>
          <Field label="To" error={partiesOk ? null : "From and To must differ."}>
            <Select value={to} onChange={(e) => setTo(e.target.value)}>
              {PARTIES.map((party) => (
                <option key={party}>{party}</option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {decide.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(decide.error, "The case could not be closed.")}
        </p>
      )}
      <Button type="submit" disabled={decide.isPending || !amountOk || !partiesOk} busy={decide.isPending}>
        {decide.isPending ? "Closing…" : "Close the case"}
      </Button>
    </form>
  );
}

function CashProblems({ q, dates }: { q: string; dates: Dates }) {
  const cases = useCashCases();
  const [open, setOpen] = useOpenParam();
  const openId = caseKey(open);
  const columns: Column<CashCase>[] = [
    { key: "id", header: "Order", cell: (c) => `#${c.id}`, sortBy: (c) => c.id },
    { key: "shop", header: "Shop", cell: (c) => c.shop_name, sortBy: (c) => c.shop_name },
    { key: "issue", header: "Problem", cell: (c) => <span className="text-ad-red">{c.cash_issue}</span> },
    { key: "when", header: "Order placed", cell: (c) => when(c.created_at), sortBy: (c) => c.created_at, wide: true },
    { key: "total", header: "Total", cell: (c) => <Money value={c.total} />, align: "right", sortBy: (c) => Number(c.total) },
  ];
  if (cases.isPending) return <Skeleton label="Loading cash problems" lines={5} />;
  if (cases.isError) return <ErrorState message="Cash problems could not be loaded." onRetry={() => void cases.refetch()} />;
  const item = cases.data.find((c) => c.id === openId);
  const needle = q.trim().toLowerCase().replace(/^#/, "");
  const rows = cases.data.filter(
    (c) => (!needle || String(c.id) === needle || c.shop_name.toLowerCase().includes(needle)) && inDates(c.created_at, dates.from, dates.to),
  );
  const dated = Boolean(dates.from || dates.to);
  return (
    <>
      <Table
        caption="Cash problems"
        rows={rows}
        columns={columns}
        rowKey={(c) => c.id}
        rowLabel={(c) => `Order #${c.id}`}
        onOpen={(c) => setOpen(`case-${c.id}`)}
        openKey={openId}
        empty={dated ? "No cash problems placed in these dates." : needle ? "No cash problem matches." : "No cash problems. Every shop has confirmed its cash."}
      />
      {openId !== null && (
        <Drawer title={`Cash problem, order #${openId}`} onClose={() => setOpen(null)}>
          {item ? (
            <div className="grid gap-5">
              <p className="font-semibold">{item.shop_name}</p>
              <p role="alert" className="rounded-lg bg-ad-red-soft px-3 py-2 font-semibold text-ad-red">
                {item.cash_issue}
              </p>
              <section aria-labelledby="records" className="grid gap-2">
                <h3 id="records" className="font-bold">
                  Cash records
                </h3>
                {item.cash.length === 0 ? (
                  <p className="text-ad-muted">No cash records yet.</p>
                ) : (
                  <ul className="grid gap-1">
                    {item.cash.map((line, index) => (
                      <li key={index} className="flex justify-between gap-4">
                        <span>
                          {line.type.replace(/_/g, " ")}: {line.from_party} to {line.to_party}
                        </span>
                        <Money value={line.amount} />
                      </li>
                    ))}
                  </ul>
                )}
                <Link href={`/admin/orders?open=order-${item.id}`} className="text-ad-blue underline-offset-2 hover:underline">
                  Open the order
                </Link>
              </section>
              <Can cap="money">
                <CaseDecision item={item} onDone={() => setOpen(null)} />
              </Can>
            </div>
          ) : (
            <p className="text-ad-muted">This case is closed or doesn&apos;t exist.</p>
          )}
        </Drawer>
      )}
    </>
  );
}

function Payments({ q, dates }: { q: string; dates: Dates }) {
  const [page, setPage] = useState(1);
  const rows = useMoneyPayments(page, q, dates);
  if (rows.isPending) return <Skeleton label="Loading payments" lines={5} />;
  if (rows.isError) return <ErrorState message="Payments could not be loaded." onRetry={() => void rows.refetch()} />;
  type Row = (typeof rows.data.results)[number];
  const columns: Column<Row>[] = [
    {
      key: "id",
      header: "Order",
      cell: (r) => (
        <Link href={`/admin/orders?open=order-${r.id}`} className="font-semibold text-ad-blue hover:underline">
          #{r.id}
        </Link>
      ),
    },
    { key: "shop", header: "Shop", cell: (r) => r.shop_name },
    {
      key: "problem",
      header: "Needs",
      cell: (r) => (
        <span className="grid gap-0.5">
          <Badge tone={PROBLEM[r.problem]?.[1] ?? "neutral"}>{PROBLEM[r.problem]?.[0] ?? r.problem}</Badge>
          {r.problem === "refund_due" && r.refund_due_at && <span className="text-sm text-ad-muted">Refund by {when(r.refund_due_at)}</span>}
        </span>
      ),
    },
    { key: "when", header: "Order placed", cell: (r) => when(r.created_at), wide: true },
    { key: "total", header: "Total", cell: (r) => <Money value={r.total} />, align: "right" },
  ];
  return (
    <div className="grid gap-3">
      <Table
        caption="Online payments that need you"
        rows={rows.data.results}
        columns={columns}
        rowKey={(r) => r.id}
        rowLabel={(r) => `Order #${r.id}`}
        empty={dates.from || dates.to ? "No online payments placed in these dates." : "No online payment needs you."}
      />
      <Pager page={page} next={rows.data.next_page} onPage={setPage} />
    </div>
  );
}

function Returns({ q, dates }: { q: string; dates: Dates }) {
  const [page, setPage] = useState(1);
  const rows = useMoneyReturns(page, q, dates);
  if (rows.isPending) return <Skeleton label="Loading returns" lines={5} />;
  if (rows.isError) return <ErrorState message="Returns could not be loaded." onRetry={() => void rows.refetch()} />;
  type Row = (typeof rows.data.results)[number];
  const columns: Column<Row>[] = [
    {
      key: "id",
      header: "Order",
      cell: (r) => (
        <Link href={`/admin/orders?open=order-${r.id}`} className="font-semibold text-ad-blue hover:underline">
          #{r.id}
        </Link>
      ),
    },
    { key: "shop", header: "Back to", cell: (r) => r.shop_name },
    { key: "when", header: "Order placed", cell: (r) => when(r.created_at), wide: true },
    { key: "items", header: "Items", cell: (r) => <Money value={r.items_total} />, align: "right" },
    { key: "fee", header: "Return fee", cell: (r) => <Money value={r.return_fee} />, align: "right" },
  ];
  return (
    <div className="grid gap-3">
      <Table
        caption="Items going back to shops"
        rows={rows.data.results}
        columns={columns}
        rowKey={(r) => r.id}
        rowLabel={(r) => `Order #${r.id}`}
        empty={dates.from || dates.to ? "No returns placed in these dates." : "No items waiting to go back to a shop."}
      />
      <Pager page={page} next={rows.data.next_page} onPage={setPage} />
    </div>
  );
}

export const LEDGER = [
  ["Cash collected by riders", "cash_collected"],
  ["Paid to shops", "paid_to_shops"],
  ["Delivery fees", "delivery_fees"],
  ["Return fees", "return_fees"],
  ["Openow fees", "openow_fees"],
] as const;

function Totals({ date }: { date: string }) {
  const totals = useMoneyTotals(date);
  return (
    <div className="grid max-w-xl gap-4">
      {totals.isPending && <Skeleton label="Loading the day's totals" lines={6} />}
      {totals.isError && <ErrorState message="Totals could not be loaded." onRetry={() => void totals.refetch()} />}
      {totals.data && (
        <>
          <dl className="divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
            {LEDGER.map(([label, key]) => (
              <div key={key} className="flex justify-between gap-4 px-4 py-2.5">
                <dt>{label}</dt>
                <dd className="font-semibold">
                  <Money value={totals.data[key]} />
                </dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 px-4 py-2.5">
              <dt>Delivered orders</dt>
              <dd className="ad-num font-semibold">{totals.data.delivered_orders}</dd>
            </div>
          </dl>
          <p className="text-sm text-ad-muted">From the day&apos;s cash records. Openow holds no customer money; this is a report only.</p>
        </>
      )}
    </div>
  );
}

const peso = (value: string | undefined) =>
  value === undefined ? "–" : `₱${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function CashDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  // UI23-5: no ?tab= → the list this admin chose in Settings.
  const view = usePageView("money");
  const pick = raw ?? view?.list ?? "cash";
  const tab: Tab = pick === "payments" || pick === "returns" || pick === "totals" ? pick : "cash";
  const summary = useMoneySummary();
  const [q, setQ] = useState("");
  const [date, setDate] = useState(() => localToday());
  // UI49: the lists' dates live in the URL, so they survive a reload and tab switches.
  const dates: Dates = { from: params.get("from") ?? "", to: params.get("to") ?? "" };
  const dated = Boolean(dates.from || dates.to);
  const setDates = (from: string, to: string) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of [
      ["from", from],
      ["to", to],
    ] as const) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const listKey = `${q}|${dates.from}|${dates.to}`;
  const s = summary.data;
  return (
    <div className="grid gap-6">
      <PageHeader
        title={<>Cash &amp; payments</>}
        description={<>The daily money check: cash problems, online payments that need you, returns and the day&apos;s totals.</>}
      />
      <StatTiles
        label="Money at a glance"
        loading={summary.isPending}
        tiles={pickTiles(
          [
            { key: "cash", label: "Cash problems", value: s?.cash_problems ?? "–", tone: s && s.cash_problems > 0 ? "amber" : "plain" },
            { key: "payments", label: "Payments to check", value: s?.payments_to_check ?? "–", tone: s && s.payments_to_check > 0 ? "amber" : "plain" },
            { key: "returns", label: "Returns waiting", value: s?.returns_waiting ?? "–" },
            { key: "carry", label: "Cash riders carry", value: peso(s?.cash_with_riders) },
            { key: "today", label: "Collected today", value: peso(s?.collected_today) },
          ],
          view?.tiles,
        )}
      />
      {summary.isError && <ErrorState message="The totals could not be loaded." onRetry={() => void summary.refetch()} />}
      <FilterRail
        filters={
          <ShowFilter
            value={tab}
            onChange={(next) => {
              const keep = new URLSearchParams(params.toString());
              keep.set("tab", next);
              router.replace(`${pathname}?${keep.toString()}`, { scroll: false });
            }}
            options={[
              { value: "cash", label: "Cash problems", icon: TriangleAlert, count: s?.cash_problems },
              { value: "payments", label: "Online payments", icon: CreditCard, count: s?.payments_to_check },
              { value: "returns", label: "Returns", icon: ArrowLeftRight, count: s?.returns_waiting },
              { value: "totals", label: "Day totals", icon: CalendarDays },
            ]}
          />
        }
        search={
          tab === "totals" ? undefined : (
            <Input type="search" aria-label="Find an order or shop" placeholder="Order # or shop" value={q} onChange={(e) => setQ(e.target.value)} />
          )
        }
        active={tab === "totals" ? undefined : dated ? 1 : 0}
        bar={
          tab === "totals" ? (
            <Field label="Day">
              <DateInput tone="admin" required value={date} max={localToday()} onChange={(v) => setDate(v || localToday())} />
            </Field>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Dates" className="w-full sm:w-72">
                <DateRangeInput tone="admin" from={dates.from} to={dates.to} onChange={(a, b) => setDates(a, b)} />
              </Field>
              {dated && (
                <Button variant="quiet" onClick={() => setDates("", "")}>
                  Clear dates
                </Button>
              )}
            </div>
          )
        }
      >
        {tab === "cash" && <CashProblems q={q} dates={dates} />}
        {tab === "payments" && <Payments key={listKey} q={q} dates={dates} />}
        {tab === "returns" && <Returns key={listKey} q={q} dates={dates} />}
        {tab === "totals" && <Totals date={date} />}
      </FilterRail>
    </div>
  );
}

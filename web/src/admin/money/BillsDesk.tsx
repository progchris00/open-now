"use client";

/**
 * UI4-7 Monthly bills: what each shop earned in a month and what it owes
 * Openow. The month and the bill filter live in the URL; a shop opens in
 * the drawer (?open=shop-3) with its bill, Record payment and its orders.
 * Every total comes from the server; nothing is added up here.
 * UI22-2: tiles for the month, the status as a Show list on the left (counts
 * from the server), Month and search above the table.
 */
import { manilaToday } from "@/components/ui/date-input";
import { MonthInput } from "@/components/ui/month-input";
import { CircleCheck, Clock, Download, Store, TriangleAlert } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { type Bill, type IncomeRow, pickTiles, useAdminBills, usePageView, useRecordPayment, useShopIncome, useShopIncomeOrders } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { formatDay, formatMonth } from "@/lib/money";

import { useOpenParam } from "../shell/useOpen";
import { Badge, type Tone } from "../ui/badge";
import { adButton, Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Drawer } from "../ui/drawer";
import { RecentDecisions } from "../ui/RecentDecisions";
import { Field, Input } from "../ui/field";
import { Money } from "../ui/money";
import { ErrorState, Skeleton } from "../ui/states";
import { type Column, Table } from "../ui/table";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { useToast } from "../ui/toast";
import { PageHeader } from "../ui/page-header";
import { Can } from "../shell/useRole";

const STATUS: Record<string, [string, Tone]> = {
  open: ["Open", "blue"],
  paid: ["Paid", "green"],
  overdue: ["Overdue", "amber"],
};

export type BillFilter = "all" | "overdue" | "open" | "paid";

/** The first day of the last full month, as YYYY-MM-01. */
export function lastFullMonth(now = new Date()): string {
  const month = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-01`;
}

/** ?month=2026-11 → 2026-11-01; anything else → the last full month. */
export function monthParam(value: string | null, now = new Date()): string {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : lastFullMonth(now);
}

export function shopKey(open: string | null): number | null {
  const match = open?.match(/^shop-(\d+)$/);
  return match ? Number(match[1]) : null;
}

export function validAmount(amount: string, balance: string): string | null {
  if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) <= 0) return "A peso amount above zero, like 500 or 500.50.";
  if (Number(amount) > Number(balance)) return `More than the balance of ₱${Number(balance).toFixed(2)}.`;
  return null;
}

function RecordPayment({ bill }: { bill: Bill }) {
  const pay = useRecordPayment();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const [amount, setAmount] = useState(bill.balance);
  const [receipt, setReceipt] = useState("");
  const [coordinator, setCoordinator] = useState("");
  const problem = validAmount(amount, bill.balance);
  return (
    <form
      className="grid gap-3 rounded-xl border border-ad-line p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pay.isPending || problem) return;
        const value = Number(amount).toFixed(2);
        const answer = await confirm({
          title: `Record ₱${value} from ${bill.shop_name}?`,
          confirmLabel: "Record payment",
          change: { before: `Balance ₱${Number(bill.balance).toFixed(2)}`, after: `Balance ₱${(Number(bill.balance) - Number(value)).toFixed(2)}` },
          body: `Receipt ${receipt.trim()}, collected by ${coordinator.trim()}.`,
        });
        if (!answer.ok) return;
        pay.mutate(
          { id: bill.id, body: { amount: value, receipt_number: receipt.trim(), coordinator: coordinator.trim() } },
          { onSuccess: () => toast(`Payment recorded for ${bill.shop_name}`) },
        );
      }}
    >
      <h3 className="font-bold">Record payment</h3>
      <Field label="Amount (₱)" error={amount ? problem : null}>
        <Input inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Receipt number">
        <Input required value={receipt} onChange={(e) => setReceipt(e.target.value)} />
      </Field>
      <Field label="Collected by">
        <Input required value={coordinator} onChange={(e) => setCoordinator(e.target.value)} />
      </Field>
      {pay.isError && (
        <p role="alert" className="text-ad-red">
          {errorMessage(pay.error, "The payment could not be saved.")}
        </p>
      )}
      <Button type="submit" disabled={pay.isPending || Boolean(problem)} busy={pay.isPending}>
        {pay.isPending ? "Saving…" : "Record payment"}
      </Button>
    </form>
  );
}

function ShopDrawer({ row, bill, month, soFar }: { row: IncomeRow; bill?: Bill; month: string; soFar: boolean }) {
  const orders = useShopIncomeOrders(row.shop_id, month);
  const status = row.bill_status ? STATUS[row.bill_status] : null;
  return (
    <div className="grid gap-5">
      <dl className="grid gap-1">
        {(
          [
            ["Income", row.income],
            ["Discounts", row.discounts],
            ["Paid online", row.online_income],
            ["Paid in cash", row.cash_income],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ad-muted">{label}</dt>
            <dd>
              <Money value={value} />
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-ad-line pt-1 font-bold">
          <dt>Owes Openow</dt>
          <dd>
            <Money value={row.fees_owed} />
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        {status ? <Badge tone={status[1]}>{status[0]}</Badge> : <Badge>{soFar ? "Billed next month" : "No bill"}</Badge>}
        {row.due_date && <span className="text-ad-muted">Due {formatDay(row.due_date)}</span>}
        {bill && Number(bill.balance) > 0 && (
          <span className="text-ad-muted">
            Balance <Money value={bill.balance} />
          </span>
        )}
      </div>
      {bill && bill.status !== "paid" && (
        <Can cap="money">
          <RecordPayment key={bill.id} bill={bill} />
        </Can>
      )}
      <section aria-labelledby="orders" className="grid gap-2">
        <h3 id="orders" className="font-bold">
          Delivered orders ({row.delivered_orders})
        </h3>
        {orders.isPending && <Skeleton label="Loading orders" />}
        {orders.isError && <ErrorState message="Orders could not be loaded." onRetry={() => void orders.refetch()} />}
        {orders.data && (
          <ul className="grid gap-1">
            {orders.data.map((order) => (
              <li key={order.id} className="flex justify-between gap-4">
                <span>
                  #{order.id}, {formatDay(order.created_at.slice(0, 10))}
                  {Number(order.discount ?? 0) > 0 && (
                    <span className="text-sm text-ad-muted">
                      {" "}
                      (discount <Money value={order.discount} />)
                    </span>
                  )}
                </span>
                <span className="text-right">
                  <Money value={order.items_total} />
                  <span className="block text-sm text-ad-muted">
                    fee <Money value={order.service_fee} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const peso = (value: string | undefined) =>
  value === undefined ? "–" : `₱${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function BillsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useOpenParam();
  // UI23-5: no ?month= / ?bills= → this admin's saved view.
  const view = usePageView("bills");
  const month = params.get("month") || view?.month !== "this" ? monthParam(params.get("month")) : `${manilaToday().slice(0, 7)}-01`;
  const income = useShopIncome(month);
  const raw = params.get("bills") ?? (view?.status === "auto" || !view ? ((income.data?.totals.overdue_count ?? 0) > 0 ? "overdue" : "all") : view.status);
  const filter: BillFilter = raw === "overdue" || raw === "open" || raw === "paid" ? raw : "all";
  const bills = useAdminBills(month);
  const go = (changes: Record<string, string>) => {
    const query = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) query.set(key, value);
    query.delete("open");
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  const all = income.data?.rows ?? [];
  const rows = filter === "all" ? all : all.filter((r) => r.bill_status === filter);
  const t = income.data?.totals;
  const overdue = all.filter((r) => r.bill_status === "overdue").length;
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => r.shop_name.toLowerCase().includes(needle)) : rows;
  const openId = shopKey(open);
  const openRow = all.find((r) => r.shop_id === openId);
  const billOf = (row: IncomeRow) => bills.data?.find((bill) => bill.id === row.bill_id);

  const columns: Column<IncomeRow>[] = [
    { key: "shop", header: "Shop", cell: (r) => r.shop_name, sortBy: (r) => r.shop_name },
    { key: "orders", header: "Orders", cell: (r) => r.delivered_orders, align: "right", sortBy: (r) => r.delivered_orders, wide: true },
    { key: "income", header: "Income", cell: (r) => <Money value={r.income} className="font-semibold" />, align: "right", sortBy: (r) => Number(r.income) },
    { key: "cash", header: "Cash", cell: (r) => <Money value={r.cash_income} />, align: "right", wide: true },
    { key: "online", header: "Online", cell: (r) => <Money value={r.online_income} />, align: "right", wide: true },
    { key: "owed", header: "Owes Openow", cell: (r) => <Money value={r.fees_owed} />, align: "right", sortBy: (r) => Number(r.fees_owed) },
    {
      key: "bill",
      header: "Bill",
      cell: (r) =>
        r.bill_status ? (
          <span className="grid gap-0.5">
            <Badge tone={STATUS[r.bill_status]?.[1] ?? "neutral"}>{STATUS[r.bill_status]?.[0] ?? r.bill_status}</Badge>
            {r.due_date && <span className="text-sm text-ad-muted">due {formatDay(r.due_date)}</span>}
          </span>
        ) : (
          <span className="text-sm text-ad-muted">{income.data?.so_far ? "Billed next month" : "No bill"}</span>
        ),
    },
  ];

  return (
    <section aria-labelledby="bills-heading" className="grid gap-6">
      <PageHeader
        id="bills-heading"
        title="Monthly bills"
        description="What each shop earned and owes Openow for the month, and payments recorded."
        actions={
          <>
            {/* UI42-4 / UI43-8: by whom and when, for money a second admin might record twice. */}
            <RecentDecisions
              title="Payments recorded recently"
              what={["bill.payment_recorded"]}
              verb={{ "bill.payment_recorded": "payment recorded" }}
              empty="No payments recorded yet."
            />
            <a className={adButton({ variant: "secondary", size: "sm" })} href={`/api/admin/bills/income?month=${month}&export=csv`} download>
              <Download aria-hidden="true" className="size-4" />
              Export CSV
            </a>
          </>
        }
      />
      {income.data?.so_far && (
        <p role="status" className="rounded-xl bg-ad-blue-soft px-4 py-2 text-ad-blue">
          {formatMonth(month)} is still running: the figures are so far.
        </p>
      )}
      {/* UI22-2: the month at a glance (every figure from the server). */}
      <StatTiles
        label={`${formatMonth(month)} at a glance`}
        loading={income.isPending}
        tiles={pickTiles(
          [
            { key: "billed", label: "Billed", value: peso(t?.billed) },
            { key: "collected", label: "Collected", value: peso(t?.collected) },
            { key: "open", label: "Still open", value: peso(t?.still_open) },
            { key: "overdue", label: "Overdue", value: t?.overdue_count ?? "–", tone: t && t.overdue_count > 0 ? "amber" : "plain" },
            { key: "shops", label: "Shops billed", value: t?.shops_billed ?? "–" },
          ],
          view?.tiles,
        )}
      />
      {income.data && all.length > 0 && (
        <p className="text-[17px] text-ad-muted">
          In {formatMonth(month)}, shops earned <Money value={income.data.totals.income} className="font-bold text-ad-ink" /> from{" "}
          <strong className="ad-num text-ad-ink">{income.data.totals.delivered_orders}</strong> delivered orders and owe Openow{" "}
          <Money value={income.data.totals.fees_owed} className="font-bold text-ad-ink" />.{" "}
          {overdue > 0 && (
            <span className="text-ad-amber-ink">
              {overdue} {overdue === 1 ? "bill is" : "bills are"} overdue.
            </span>
          )}
        </p>
      )}
      <p className="text-sm text-ad-muted">
        Income is the items total of delivered orders after discounts, without the delivery fee (the rider&apos;s) and the service fee (Openow&apos;s). Failed
        and cancelled orders never count.
      </p>
      <FilterRail
        filters={
          <ShowFilter
            value={filter}
            onChange={(value) => go({ bills: value })}
            options={[
              { value: "all", label: "All shops", icon: Store, count: income.data ? all.length : undefined },
              { value: "overdue", label: "Overdue", icon: TriangleAlert, count: t?.overdue_count },
              { value: "open", label: "Open", icon: Clock, count: t?.open_count },
              { value: "paid", label: "Paid", icon: CircleCheck, count: t?.paid_count },
            ]}
          />
        }
        search={<Input type="search" aria-label="Find a shop" placeholder="Shop name" value={q} onChange={(e) => setQ(e.target.value)} />}
        active={params.get("month") ? 1 : 0}
        bar={
          <>
            <Field label="Month">
              {/* UI22-0: our month picker (no future months), not the browser's box. */}
              <MonthInput tone="admin" value={month.slice(0, 7)} max={manilaToday().slice(0, 7)} onChange={(m) => m && go({ month: m })} />
            </Field>
          </>
        }
      >
        {income.isPending ? (
          <Skeleton label="Adding up the month" lines={6} />
        ) : income.isError ? (
          <ErrorState message="Bills could not be loaded." onRetry={() => void income.refetch()} />
        ) : (
          <Table
            caption={`Shop income and bills for ${formatMonth(month)}`}
            prefKey="shop-income"
            rows={shown}
            columns={columns}
            rowKey={(r) => r.shop_id}
            rowLabel={(r) => r.shop_name}
            onOpen={(r) => setOpen(`shop-${r.shop_id}`)}
            openKey={openId}
            empty={all.length === 0 ? "No delivered orders this month." : "No bills match."}
          />
        )}
      </FilterRail>
      {openRow && (
        <Drawer title={`${openRow.shop_name}, ${formatMonth(month)}`} onClose={() => setOpen(null)}>
          <ShopDrawer row={openRow} bill={billOf(openRow)} month={month} soFar={Boolean(income.data?.so_far)} />
        </Drawer>
      )}
    </section>
  );
}

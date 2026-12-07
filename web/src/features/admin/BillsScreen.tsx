"use client";

/**
 * A6 Monthly bills (S4-05.2): every shop's bill and recording a cash payment.
 *
 * AD3: one row per shop for the chosen month (default the last full month):
 * income from delivered orders (items after discounts, without delivery and
 * service fees), discounts, online vs cash, what the shop owes Openow, and
 * the bill's status. Sort, search, a totals row and CSV export; open a shop
 * to check its orders one by one. All figures come from the server.
 *
 * UI3-6: one page header with the month and filters, a month summary in
 * figure tiles, and a calmer table (sticky head, tabular figures).
 */
import { Download } from "lucide-react";
import { useMemo, useState } from "react";

import {
  type Bill,
  type IncomeRow,
  useAdminBills,
  useRecordPayment,
  useShopIncome,
  useShopIncomeOrders,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatDay, formatMonth, formatPeso } from "@/lib/money";

import { PageHeader } from "./ui/PageHeader";
import { StatTile } from "./ui/StatTile";

function PaymentDialog({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const pay = useRecordPayment();
  const [amount, setAmount] = useState(bill.balance);
  const [receipt, setReceipt] = useState("");
  const [coordinator, setCoordinator] = useState("");
  return (
    <Dialog title={`Payment for ${bill.shop_name}`} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          pay.mutate(
            {
              id: bill.id,
              body: {
                amount: (Number(amount) || 0).toFixed(2),
                receipt_number: receipt.trim(),
                coordinator: coordinator.trim(),
              },
            },
            { onSuccess: onClose },
          );
        }}
      >
        <Field label="Amount">
          <Input inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Receipt number">
          <Input required value={receipt} onChange={(e) => setReceipt(e.target.value)} />
        </Field>
        <Field label="Coordinator">
          <Input required value={coordinator} onChange={(e) => setCoordinator(e.target.value)} />
        </Field>
        {pay.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(pay.error, "The payment could not be saved.")}
          </p>
        )}
        <Button type="submit" disabled={pay.isPending}>
          Save payment
        </Button>
      </form>
    </Dialog>
  );
}

/** The first day of the last full month, as YYYY-MM-01. */
export function lastFullMonth(now = new Date()): string {
  const month = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-01`;
}

const STATUS = {
  open: { label: "Open", tone: "warning" },
  paid: { label: "Paid", tone: "good" },
  overdue: { label: "Overdue", tone: "danger" },
} as const;

type Sort = "income" | "fees_owed" | "name";

function ShopOrders({ row, month, onClose }: { row: IncomeRow; month: string; onClose: () => void }) {
  const orders = useShopIncomeOrders(row.shop_id, month);
  return (
    <Dialog title={`${row.shop_name} · ${formatMonth(month)}`} onClose={onClose}>
      {orders.isPending && <LoadingState label="Loading orders…" />}
      {orders.isError && (
        <ErrorState message="Orders could not be loaded." onRetry={() => void orders.refetch()} />
      )}
      {orders.data && (
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 pr-2">Order</th>
                <th className="py-1 pr-2">Date</th>
                <th className="py-1 pr-2 text-right">Items</th>
                <th className="py-1 pr-2 text-right">Discount</th>
                <th className="py-1 text-right">Openow fee</th>
              </tr>
            </thead>
            <tbody>
              {orders.data.map((order) => (
                <tr key={order.id} className="border-t border-line">
                  <td className="py-1 pr-2">#{order.id}</td>
                  <td className="py-1 pr-2">{formatDay(order.created_at.slice(0, 10))}</td>
                  <td className="py-1 pr-2 text-right">{formatPeso(order.items_total)}</td>
                  <td className="py-1 pr-2 text-right">{formatPeso(order.discount ?? "0")}</td>
                  <td className="py-1 text-right">{formatPeso(order.service_fee)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}

export function BillsScreen() {
  const [month, setMonth] = useState(lastFullMonth);
  const [sort, setSort] = useState<Sort>("income");
  const [search, setSearch] = useState("");
  const [paying, setPaying] = useState<Bill | null>(null);
  const [opened, setOpened] = useState<IncomeRow | null>(null);
  const income = useShopIncome(month);
  const bills = useAdminBills(month);

  const rows = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    const found = (income.data?.rows ?? []).filter((row) => row.shop_name.toLowerCase().includes(wanted));
    return found.sort((a, b) =>
      sort === "name" ? a.shop_name.localeCompare(b.shop_name) : Number(b[sort]) - Number(a[sort]),
    );
  }, [income.data, search, sort]);

  const billOf = (row: IncomeRow) => bills.data?.find((bill) => bill.id === row.bill_id);
  const allRows = income.data?.rows ?? [];
  const overdue = allRows.filter((row) => row.bill_status === "overdue").length;
  const paid = allRows.filter((row) => row.bill_status === "paid").length;
  const billed = allRows.filter((row) => row.bill_status).length;
  const csv = `/api/admin/bills/income?month=${month}&export=csv`;

  return (
    <section aria-labelledby="bills-heading" className="grid gap-6">
      <PageHeader
        title={<span id="bills-heading">Monthly bills</span>}
        description={`What each shop earned in ${formatMonth(month)} and what it owes Openow.`}
        actions={
          <a className={buttonVariants({ variant: "secondary", size: "sm" })} href={csv} download>
            <Download aria-hidden="true" className="size-4" />
            Export CSV
          </a>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Month">
            <Input
              type="month"
              value={month.slice(0, 7)}
              onChange={(event) => event.target.value && setMonth(`${event.target.value}-01`)}
            />
          </Field>
          <Field label="Search shop">
            <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          </Field>
          <Field label="Sort by">
            <select
              className="h-11 rounded-control border border-field bg-surface px-3 font-normal"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
            >
              <option value="income">Income</option>
              <option value="fees_owed">Amount owed</option>
              <option value="name">Shop name</option>
            </select>
          </Field>
        </div>
      </PageHeader>
      {income.data && income.data.rows.length > 0 && (
        <div role="group" aria-label="Month summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile label="Shop income" value={formatPeso(income.data.totals.income)} hint={`${income.data.totals.delivered_orders} delivered orders`} />
          <StatTile label="Owes Openow" value={formatPeso(income.data.totals.fees_owed)} hint={`Openow fees for ${formatMonth(month)}`} />
          <StatTile
            label="Bills overdue"
            value={overdue}
            tone={overdue > 0 ? "warning" : "default"}
            hint={overdue > 0 ? "Record a payment or follow up" : "None overdue"}
          />
          <StatTile label="Bills paid" value={paid} hint={`of ${billed} billed`} />
        </div>
      )}
      {income.data?.so_far && (
        <p className="rounded-control bg-warning-soft px-3 py-2 text-sm font-bold text-warning">
          This month is still running: the figures are so far.
        </p>
      )}
      {income.isPending && <LoadingState label="Adding up the month…" />}
      {income.isError && (
        <ErrorState message="Bills could not be loaded." onRetry={() => void income.refetch()} />
      )}
      {income.data && income.data.rows.length === 0 && <EmptyState title="No delivered orders this month." />}
      {income.data && income.data.rows.length > 0 && (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full min-w-[56rem] text-sm">
            <caption className="sr-only">Shop income and bills for {formatMonth(month)}</caption>
            <thead className="sticky top-0 bg-canvas text-left text-label text-muted">
              <tr>
                <th scope="col" className="px-3 py-3">Shop</th>
                <th scope="col" className="px-3 py-3 text-right">Orders</th>
                <th scope="col" className="px-3 py-3 text-right">Income</th>
                <th scope="col" className="px-3 py-3 text-right">Discounts</th>
                <th scope="col" className="px-3 py-3 text-right">Online</th>
                <th scope="col" className="px-3 py-3 text-right">Cash</th>
                <th scope="col" className="px-3 py-3 text-right">Owes Openow</th>
                <th scope="col" className="px-3 py-3">Bill</th>
                <th scope="col" className="px-3 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const status = row.bill_status ? STATUS[row.bill_status as keyof typeof STATUS] : null;
                const bill = billOf(row);
                return (
                  <tr key={row.shop_id} aria-label={row.shop_name} className="border-t border-line tabular-nums hover:bg-canvas/60">
                    <th scope="row" className="px-3 py-3 text-left">
                      <button type="button" className="font-bold text-brand underline" onClick={() => setOpened(row)}>
                        {row.shop_name}
                      </button>
                    </th>
                    <td className="px-3 py-3 text-right">{row.delivered_orders}</td>
                    <td className="px-3 py-3 text-right font-bold">{formatPeso(row.income)}</td>
                    <td className="px-3 py-3 text-right">{formatPeso(row.discounts)}</td>
                    <td className="px-3 py-3 text-right">{formatPeso(row.online_income)}</td>
                    <td className="px-3 py-3 text-right">{formatPeso(row.cash_income)}</td>
                    <td className="px-3 py-3 text-right">{formatPeso(row.fees_owed)}</td>
                    <td className="px-3 py-3">
                      {status ? (
                        <span className="grid gap-0.5">
                          <Badge tone={status.tone} dot className="justify-self-start">
                            {status.label}
                          </Badge>
                          {row.due_date && <span className="text-xs text-muted">due {formatDay(row.due_date)}</span>}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">{income.data.so_far ? "Billed next month" : "No bill"}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {bill && bill.status !== "paid" && (
                        <Button size="sm" onClick={() => setPaying(bill)}>
                          Record payment
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-line bg-canvas font-bold tabular-nums">
              <tr aria-label="Totals">
                <th scope="row" className="px-3 py-3 text-left">Totals</th>
                <td className="px-3 py-3 text-right">{income.data.totals.delivered_orders}</td>
                <td className="px-3 py-3 text-right">{formatPeso(income.data.totals.income)}</td>
                <td className="px-3 py-3 text-right">{formatPeso(income.data.totals.discounts)}</td>
                <td className="px-3 py-3 text-right">{formatPeso(income.data.totals.online_income)}</td>
                <td className="px-3 py-3 text-right">{formatPeso(income.data.totals.cash_income)}</td>
                <td className="px-3 py-3 text-right">{formatPeso(income.data.totals.fees_owed)}</td>
                <td className="px-3 py-3" colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="text-sm text-muted">
        Income is the items total of delivered orders after discounts, without the delivery fee (the
        rider&apos;s) and the service fee (Openow&apos;s). Failed and cancelled orders never count.
      </p>
      {paying && <PaymentDialog bill={paying} onClose={() => setPaying(null)} />}
      {opened && <ShopOrders row={opened} month={month} onClose={() => setOpened(null)} />}
    </section>
  );
}

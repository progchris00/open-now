"use client";

/**
 * M5 Records: the shop's order history for a date range (and status), the
 * totals and day totals, the cash ledger with riders, and a CSV download of
 * the same list. Everything comes from the read-only orders and cash records.
 */
import { useState } from "react";

import { recordsCsvHref, type RecordsFilters, useMerchantRecords } from "@/api/merchant";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { DateRangeInput } from "@/components/ui/date-range-input";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

const STATUSES: [string, string][] = [
  ["", "All"],
  ["new", "New"],
  ["accepted", "Accepted"],
  ["preparing", "Preparing"],
  ["ready", "Ready"],
  ["with_rider", "With rider"],
  ["delivered", "Delivered"],
  ["rejected", "Rejected"],
  ["cancelled", "Cancelled"],
  ["failed", "Failed delivery"],
  ["not_collected", "Payment not collected"],
];
const STATUS_LABEL = Object.fromEntries(STATUSES);

const CASH_LABEL: Record<string, string> = {
  shop_payout: "Cash from rider",
  refund: "Refund to rider",
  return_fee: "Return fee to rider",
};

function placed(iso: string): string {
  return new Date(iso).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const cell = "p-3";

export function RecordsScreen() {
  const [filters, setFilters] = useState<RecordsFilters>({ from: "", to: "", status: "", page: 1 });
  const records = useMerchantRecords(filters);
  const data = records.data;
  const change = (patch: Partial<RecordsFilters>) =>
    setFilters((current) => ({ ...current, page: 1, ...patch }));
  const shown = { from: filters.from || data?.from || "", to: filters.to || data?.to || "" };

  return (
    <section aria-labelledby="records-heading" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="records-heading" className="text-2xl font-bold">
          Records
        </h1>
        {data && (
          <a
            href={recordsCsvHref({ ...shown, status: filters.status })}
            download
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            Download CSV
          </a>
        )}
      </div>

      <Card className="grid gap-3 md:grid-cols-3 md:items-end">
        {/* UI22-0: one range field. */}
        <div className="grid gap-1.5 md:col-span-2">
          <span id="records-dates" className="font-bold">
            Dates
          </span>
          <DateRangeInput id="records-dates-field" labelledBy="records-dates" from={shown.from} to={shown.to} onChange={(from, to) => change({ from, to })} />
        </div>
        <Field label="Status">
          <Select value={filters.status} onChange={(event) => change({ status: event.target.value })}>
            {STATUSES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </Card>

      {records.isPending && <LoadingState />}
      {records.isError && (
        <ErrorState
          message="Records could not be loaded. Check the dates (at most 93 days)."
          onRetry={() => void records.refetch()}
        />
      )}

      {data && (
        <>
          <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {(
              [
                ["Orders", String(data.totals.orders)],
                ["Delivered", String(data.totals.delivered)],
                ["Items sold", String(data.totals.items_sold)],
                ["Sales", formatPeso(data.totals.sales)],
                ["Cash from riders", formatPeso(data.totals.cash_received)],
                ["Refunds", formatPeso(data.totals.refunds)],
                ["Return fees", formatPeso(data.totals.return_fees)],
              ] as const
            ).map(([label, value]) => (
              <Card key={label} className="grid gap-1 p-4">
                <span className="text-sm text-muted">{label}</span>
                <span className="text-xl font-bold">{value}</span>
              </Card>
            ))}
          </section>
          <p className="text-sm text-muted">
            Sales and items sold count delivered orders only.
          </p>

          {data.count === 0 ? (
            <EmptyState title="No orders in these dates." />
          ) : (
            <>
              <section aria-label="Day totals" className="grid gap-2">
                <h2 className="font-bold">By day</h2>
                <div className="overflow-x-auto rounded-card border border-line bg-surface">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-canvas">
                      <tr>
                        <th className={cell}>Day</th>
                        <th className={cell}>Orders</th>
                        <th className={cell}>Items sold</th>
                        <th className={cell}>Sales</th>
                        <th className={cell}>Cash from riders</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.days.map((day) => (
                        <tr key={day.date} className="border-t border-line">
                          <td className={cell}>{day.date}</td>
                          <td className={cell}>{day.orders}</td>
                          <td className={cell}>{day.items_sold}</td>
                          <td className={cell}>{formatPeso(day.sales)}</td>
                          <td className={cell}>{formatPeso(day.cash_received)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section aria-label="Orders" className="grid gap-2">
                <h2 className="font-bold">Orders ({data.count})</h2>
                <div className="overflow-x-auto rounded-card border border-line bg-surface">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-canvas">
                      <tr>
                        <th className={cell}>Order</th>
                        <th className={cell}>Placed</th>
                        <th className={cell}>Status</th>
                        <th className={cell}>Customer</th>
                        <th className={cell}>Items</th>
                        <th className={cell}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.orders.map((order) => (
                        <tr key={order.id} className="border-t border-line">
                          <td className={`${cell} font-bold`}>#{order.id}</td>
                          <td className={cell}>{placed(order.created_at)}</td>
                          <td className={cell}>{STATUS_LABEL[order.status ?? ""] ?? order.status}</td>
                          <td className={cell}>{order.customer_name}</td>
                          <td className={cell}>{order.items}</td>
                          <td className={cell}>{formatPeso(order.total ?? "0")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.pages > 1 && (
                  <div className="flex items-center gap-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={data.page <= 1}
                      onClick={() => setFilters((current) => ({ ...current, page: data.page - 1 }))}
                    >
                      Newer
                    </Button>
                    <span className="text-sm text-muted">
                      Page {data.page} of {data.pages}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={data.page >= data.pages}
                      onClick={() => setFilters((current) => ({ ...current, page: data.page + 1 }))}
                    >
                      Older
                    </Button>
                  </div>
                )}
              </section>
            </>
          )}

          <section aria-label="Cash ledger" className="grid gap-2">
            <h2 className="font-bold">Cash with riders</h2>
            {data.cash.length === 0 ? (
              <p className="text-sm text-muted">No cash records in these dates.</p>
            ) : (
              <div className="overflow-x-auto rounded-card border border-line bg-surface">
                <table className="w-full text-left text-sm">
                  <thead className="bg-canvas">
                    <tr>
                      <th className={cell}>When</th>
                      <th className={cell}>Order</th>
                      <th className={cell}>What</th>
                      <th className={cell}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.cash.map((entry) => (
                      <tr key={entry.id} className="border-t border-line">
                        <td className={cell}>{placed(entry.created_at)}</td>
                        <td className={cell}>#{entry.order}</td>
                        <td className={cell}>{CASH_LABEL[entry.type] ?? entry.type}</td>
                        <td className={cell}>
                          {entry.to_party === "shop" ? "+" : "−"}
                          {formatPeso(entry.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}

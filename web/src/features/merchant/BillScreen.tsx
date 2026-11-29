"use client";

/**
 * M8 Monthly bill and records (S3-15.2): this month so far, and each bill
 * with what to pay, by when, or that it is paid. Desktop: side by side.
 */
import { useMerchantBills } from "@/api/merchant";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatDay, formatMonth, formatPeso } from "@/lib/money";

export function BillScreen() {
  const bills = useMerchantBills();
  if (bills.isPending) return <LoadingState />;
  if (bills.isError) {
    return <ErrorState message="Your bills could not be loaded." onRetry={() => void bills.refetch()} />;
  }
  const { this_month: now, bills: rows } = bills.data;

  return (
    <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start">
      <section aria-label="This month so far">
        <Card className="grid gap-2">
          <h1 className="text-2xl font-bold">Monthly bill</h1>
          <p className="text-muted">{formatMonth(now.month)} so far</p>
          <dl className="grid gap-1">
            <div className="flex justify-between">
              <dt>{now.delivered_orders} delivered orders</dt>
              <dd>{formatPeso(now.fees)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Subscription</dt>
              <dd>{formatPeso(now.subscription)}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted">
            Pay the area coordinator in cash when the bill comes, and keep the receipt.
          </p>
        </Card>
      </section>
      <section aria-label="Bills" className="grid gap-3">
        <h2 className="font-bold">Bills</h2>
        {rows.length === 0 && <EmptyState title="No bills yet." />}
        {rows.map((bill) => (
          <Card key={bill.id} className="grid gap-1 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{formatMonth(bill.month)}</h3>
              <Badge tone={bill.status === "paid" ? "good" : "warning"}>
                {bill.status === "paid" ? "Paid" : "Open"}
              </Badge>
            </div>
            <p className="text-sm text-muted">
              {bill.delivered_orders} orders · fees {formatPeso(bill.fees)} · subscription{" "}
              {formatPeso(bill.subscription)}
            </p>
            {bill.status === "paid" ? (
              <p className="font-bold">{formatPeso(bill.total)} paid</p>
            ) : (
              <p className="font-bold">
                Pay {formatPeso(bill.balance)} by {formatDay(bill.due_date)}
              </p>
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}

"use client";

/**
 * R3 Earnings: what the rider earned today, this week and this month
 * (delivery fees and return fees), the cash on hand now, and the delivered
 * orders this month.
 */
import { useRiderEarnings } from "@/api/rider";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatPeso } from "@/lib/money";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RiderEarnings() {
  const earnings = useRiderEarnings();
  if (earnings.isPending) return <LoadingState />;
  if (earnings.isError) {
    return (
      <ErrorState message="Earnings could not be loaded." onRetry={() => void earnings.refetch()} />
    );
  }
  const data = earnings.data;
  const periods = [
    ["Today", data.today],
    ["This week", data.week],
    ["This month", data.month],
  ] as const;

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">Earnings</h1>
      <div className="grid gap-3 md:grid-cols-4">
        {periods.map(([label, period]) => (
          <section key={label} aria-label={label}>
            <Card className="grid gap-1 p-4">
              <span className="text-sm text-muted">{label}</span>
              <span className="text-2xl font-bold">{formatPeso(period.fees)}</span>
              <span className="text-sm text-muted">
                {`${period.deliveries} ${period.deliveries === 1 ? "delivery" : "deliveries"}`}
              </span>
              {Number(period.return_fees) > 0 && (
                <span className="text-sm text-muted">
                  Return fees {formatPeso(period.return_fees)}
                </span>
              )}
            </Card>
          </section>
        ))}
        <Card className="grid gap-1 p-4">
          <span className="text-sm text-muted">Cash on hand now</span>
          <span className="text-2xl font-bold">{formatPeso(data.cash_on_hand)}</span>
          <span className="text-sm text-muted">Yours: no end-of-day handover.</span>
        </Card>
      </div>

      <section aria-label="Delivered orders" className="grid gap-2">
        <h2 className="font-bold">Delivered this month</h2>
        {data.orders.length === 0 ? (
          <EmptyState title="No deliveries yet this month." />
        ) : (
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-canvas">
                <tr>
                  <th className="p-3">When</th>
                  <th className="p-3">Shop</th>
                  <th className="p-3">Your fee</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => (
                  <tr key={order.id} className="border-t border-line">
                    <td className="p-3">{when(order.delivered_at)}</td>
                    <td className="p-3">{order.shop_name}</td>
                    <td className="p-3 font-bold">{formatPeso(order.fee)}</td>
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

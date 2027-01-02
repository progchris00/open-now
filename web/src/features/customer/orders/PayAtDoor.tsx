/**
 * S3-06.1 Pay at the door and the Delivered record.
 *
 * PayAtDoor: while the rider has the order, the amount to pay is shown
 * large with the bill and the change, and a button to call the rider.
 * DeliveredRecord: after Delivered, the receipt (items, fees, paid, change
 * and time) with Order again and Report a problem.
 *
 * Phone: the amount card full width, buttons at the bottom. Tablet: the
 * receipt card centered. Desktop: Order again and Report a problem beside
 * the receipt.
 */
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ReportProblem } from "@/features/support/ReportProblem";
import { discountLabel, formatPeso } from "@/lib/money";

type Money = string | undefined;

type PayAtDoorProps = {
  order: {
    total?: Money;
    bill?: Money;
    change?: Money;
    rider?: { name?: string; mobile: string } | null;
    payment?: { method: string; door_amount: string };
  };
};

export function PayAtDoor({ order }: PayAtDoorProps) {
  return (
    <Card>
      <section aria-labelledby="pay-heading" className="grid gap-3 text-center">
        <h2 id="pay-heading" className="font-bold">
          Pay at the door
        </h2>
        {order.payment?.method === "online" ? (
          <>
            <p className="text-5xl font-bold tabular-nums">
              {formatPeso(order.payment.door_amount)}
            </p>
            <p className="text-lg">The delivery fee, in cash. The order is paid online.</p>
          </>
        ) : (
          <>
            <p className="text-5xl font-bold tabular-nums">{formatPeso(order.total ?? "0")}</p>
            <p className="text-lg">You pay with {formatPeso(order.bill ?? "0")}</p>
            <p className="text-lg font-bold text-brand">
              Your change: {formatPeso(order.change ?? "0")}
            </p>
          </>
        )}
        <p className="text-sm text-muted">Cash only. Count your change before the rider leaves.</p>
        {order.rider?.name && (
          <p className="font-bold">{order.rider.name} is bringing your order.</p>
        )}
        {order.rider && (
          <a
            href={`tel:${order.rider.mobile}`}
            className={buttonVariants({ variant: "secondary", size: "lg" })}
          >
            Call your rider
          </a>
        )}
      </section>
    </Card>
  );
}

type RecordProps = {
  order: {
    id: number;
    shop: { id: number; name: string };
    items: { name: string; quantity: number; line_total: string }[];
    delivery_fee?: Money;
    service_fee?: Money;
    discount?: Money;
    discount_percent?: string | null;
    total?: Money;
    bill?: Money;
    change?: Money;
    history: { status: string; changed_at: string }[];
  };
};

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between font-bold" : "flex justify-between"}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function DeliveredRecord({ order }: RecordProps) {
  const delivered = order.history.find((row) => row.status === "delivered")?.changed_at;
  return (
    <div className="grid gap-4 md:mx-auto md:w-full md:max-w-xl xl:max-w-none xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start">
      <Card>
        <section aria-labelledby="record-heading" className="grid gap-3">
          <h2 id="record-heading" className="text-xl font-bold">
            Delivered
          </h2>
          {delivered && (
            <p className="text-sm text-muted">
              Delivered{" "}
              {new Date(delivered).toLocaleString("en-PH", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Manila",
              })}{" "}
              · {order.shop.name} · Order #{order.id}
            </p>
          )}
          <dl className="grid gap-1">
            {order.items.map((item, index) => (
              <Row key={index} label={`${item.quantity} × ${item.name}`} value={formatPeso(item.line_total)} />
            ))}
          </dl>
          <dl className="grid gap-1 border-t border-line pt-2 text-muted">
            <Row label="Delivery fee" value={formatPeso(order.delivery_fee ?? "0")} />
            <Row label="Service fee" value={formatPeso(order.service_fee ?? "0")} />
            {Number(order.discount ?? 0) > 0 && (
              <Row label={discountLabel(order.discount_percent)} value={`−${formatPeso(order.discount ?? "0")}`} />
            )}
          </dl>
          <dl className="grid gap-1 border-t border-line pt-2">
            <Row label="Total" value={formatPeso(order.total ?? "0")} strong />
            <Row label="Paid" value={formatPeso(order.bill ?? "0")} />
            <Row label="Change" value={formatPeso(order.change ?? "0")} />
          </dl>
        </section>
      </Card>
      <div className="grid gap-2">
        <Link href={`/shops/${order.shop.id}`} className={buttonVariants({ size: "lg" })}>
          Order again
        </Link>
        <ReportProblem orderId={order.id} />
      </div>
    </div>
  );
}

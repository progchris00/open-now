/** The cash box: subtotal, delivery fee, service fee, discount and total. */
import type { Quote } from "@/api/orders";
import { formatPeso } from "@/lib/money";

export function CashBox({ quote }: { quote: Quote }) {
  const rows: [string, string][] = [
    ["Subtotal", formatPeso(quote.items_total)],
    ["Delivery fee", formatPeso(quote.delivery_fee)],
    ["Service fee", formatPeso(quote.service_fee)],
  ];
  if (Number(quote.discount) > 0) {
    rows.push(["Senior/PWD discount", `−${formatPeso(quote.discount)}`]);
  }
  return (
    <section aria-label="Cash to prepare" className="grid gap-2">
      <dl className="grid gap-1">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between text-muted">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="flex justify-between border-t border-line pt-2 text-lg font-bold">
          <dt>Total, cash on delivery</dt>
          <dd>{formatPeso(quote.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** The cash box: subtotal, delivery fee, service fee, discount and total. */
import { discountLabel, formatPeso } from "@/lib/money";

type Amounts = Partial<
  Record<"items_total" | "delivery_fee" | "service_fee" | "discount" | "total", string>
> & { discount_percent?: string | null };

export function CashBox({ quote }: { quote: Amounts }) {
  const rows: [string, string][] = [
    ["Subtotal", formatPeso(quote.items_total ?? "0")],
    ["Delivery fee", formatPeso(quote.delivery_fee ?? "0")],
    ["Service fee", formatPeso(quote.service_fee ?? "0")],
  ];
  if (Number(quote.discount ?? 0) > 0) {
    rows.push([discountLabel(quote.discount_percent), `−${formatPeso(quote.discount ?? "0")}`]);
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
          <dd>{formatPeso(quote.total ?? "0")}</dd>
        </div>
      </dl>
    </section>
  );
}

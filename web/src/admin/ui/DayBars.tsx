/**
 * UI5-1: orders per day as bars, with the same numbers in a table for
 * screen readers. One colour (the admin green); the busiest day is labelled,
 * every bar has a title with its day, orders and sales.
 */
import type { DailyRow } from "@/api/admin";

const H = 160;
const GAP = 2;

const peso = (value: string | number) =>
  `₱${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });

export function barHeights(rows: Pick<DailyRow, "orders">[], height = H): number[] {
  const top = Math.max(1, ...rows.map((r) => r.orders));
  return rows.map((r) => (r.orders === 0 ? 0 : Math.max(2, Math.round((r.orders / top) * height))));
}

export function DayBars({ rows, caption }: { rows: DailyRow[]; caption: string }) {
  const heights = barHeights(rows);
  const width = Math.max(rows.length * 12, 240);
  const bar = width / Math.max(rows.length, 1) - GAP;
  const busiest = rows.reduce((best, row, i) => (row.orders > (rows[best]?.orders ?? -1) ? i : best), 0);
  const total = rows.reduce((sum, r) => sum + r.orders, 0);
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${width} ${H + 18}`} className="h-48 w-full" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2={width} y1={H} y2={H} className="stroke-ad-line" strokeWidth="1" />
        {rows.map((row, i) => (
          <rect key={row.day} x={i * (bar + GAP)} y={H - heights[i]} width={bar} height={heights[i]} rx="1.5" className="fill-ad-green">
            <title>{`${dayLabel(row.day)}: ${row.orders} orders, ${peso(row.sales)}`}</title>
          </rect>
        ))}
      </svg>
      <figcaption className="flex flex-wrap justify-between gap-2 text-sm text-ad-muted">
        <span>
          {caption}: <strong className="ad-num text-ad-ink">{total}</strong> orders
        </span>
        {total > 0 && (
          <span>
            Busiest: {dayLabel(rows[busiest].day)}, <span className="ad-num">{rows[busiest].orders}</span>
          </span>
        )}
      </figcaption>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Orders</th>
            <th scope="col">Delivered</th>
            <th scope="col">Cancelled</th>
            <th scope="col">Sales</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.day}>
              <th scope="row">{dayLabel(row.day)}</th>
              <td>{row.orders}</td>
              <td>{row.delivered}</td>
              <td>{row.cancelled}</td>
              <td>{peso(row.sales)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

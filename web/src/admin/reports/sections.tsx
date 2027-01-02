"use client";

/**
 * UI23-4 The Reports sections. Each section is one server call
 * (/api/admin/reports/charts/<section>), so a slow or failing one never
 * blocks the rest. Each card: a heading, a takeaway in words, the chart
 * (a picture), and the same numbers as a table under "Show as table".
 */
import dynamic from "next/dynamic";
import type { ReactNode } from "react";

import { type ChartQuery, useReportCharts } from "@/api/admin";
import { orderStatus } from "@/features/admin/ui/status";

import { TYPES } from "../trust/ComplaintsDesk";
import { ErrorState, Skeleton } from "../ui/states";
import type { ColorName, Series } from "./charts";

const TimeChart = dynamic(() => import("./charts").then((m) => m.TimeChart), { ssr: false });
const RankChart = dynamic(() => import("./charts").then((m) => m.RankChart), { ssr: false });
const ShareChart = dynamic(() => import("./charts").then((m) => m.ShareChart), { ssr: false });
const HeatGrid = dynamic(() => import("./charts").then((m) => m.HeatGrid), { ssr: false });

export const SECTIONS = [
  { value: "overview", label: "Overview" },
  { value: "orders", label: "Orders" },
  { value: "sales", label: "Sales" },
  { value: "speed", label: "Speed" },
  { value: "delivery", label: "Delivery" },
  { value: "customers", label: "Customers" },
  { value: "money", label: "Money" },
  { value: "trust", label: "Complaints & ratings" },
  { value: "shops", label: "Shops & areas" },
] as const;
export type Section = (typeof SECTIONS)[number]["value"];

type Row = Record<string, unknown> & { period: string };
type Data = Record<string, unknown> & { bucket: "day" | "week"; per_period?: Row[] };

export const peso = (v: number) => `₱${v.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const sum = (rows: Row[], key: string) => rows.reduce((t, r) => t + (num(r[key]) ?? 0), 0);
export const periodName = (iso: string, bucket: "day" | "week") => {
  const d = new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return bucket === "week" ? `Week of ${d}` : d;
};
const minutesText = (v: number | null) => (v === null ? "No data" : v < 60 ? `${Math.round(v)} min` : `${Math.floor(v / 60)} h ${Math.round(v % 60)} min`);

/** The busiest period for a key, in words. */
function best(rows: Row[], key: string, bucket: "day" | "week", label: string, format: (v: number) => string = String): string {
  const top = rows.reduce<Row | null>((b, r) => ((num(r[key]) ?? 0) > (num(b?.[key]) ?? -1) ? r : b), null);
  if (!top || !num(top[key])) return "Nothing yet in these dates.";
  return `${label}: ${periodName(top.period, bucket)} (${format(num(top[key]) ?? 0)}).`;
}

export function ChartCard({
  title,
  takeaway,
  chart,
  head,
  rows,
  wide = false,
}: {
  title: string;
  takeaway: string;
  chart: ReactNode;
  head: string[];
  rows: (string | number)[][];
  wide?: boolean;
}) {
  const id = `chart-${title.toLowerCase().replaceAll(/[^a-z]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={`grid min-w-0 grid-cols-1 content-start gap-3 rounded-xl border border-ad-line bg-ad-surface p-4 ${wide ? "lg:col-span-2" : ""}`}
    >
      <h2 id={id} className="text-[19px] font-bold">
        {title}
      </h2>
      <p className="text-ad-muted">{takeaway}</p>
      {rows.length === 0 ? <p className="rounded-lg bg-ad-raised px-3 py-6 text-center text-ad-muted">No data in these dates.</p> : chart}
      {rows.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-ad-muted">Show as table</summary>
          <div className="mt-2 max-h-72 overflow-auto">
            <table className="w-full">
              <caption className="sr-only">{title}</caption>
              <thead className="text-left text-ad-muted">
                <tr>
                  {head.map((h) => (
                    <th key={h} scope="col" className="py-1 pr-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className="border-t border-ad-line">
                    {row.map((cell, j) =>
                      j === 0 ? (
                        <th key={j} scope="row" className="py-1 pr-3 text-left font-medium">
                          {cell}
                        </th>
                      ) : (
                        <td key={j} className="ad-num py-1 pr-3">
                          {cell}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

function chartRows(rows: Row[], bucket: "day" | "week", series: { key: string }[]) {
  return rows.map((r) => ({ ...r, label: periodName(r.period, bucket), ...Object.fromEntries(series.map((s) => [s.key, num(r[s.key])])) }));
}

function TimeCard({
  title,
  data,
  series,
  takeaway,
  format = String,
  target,
  domain,
  wide,
}: {
  title: string;
  data: Data;
  series: Series[];
  takeaway: string;
  format?: (v: number) => string;
  target?: { value: number; label: string };
  domain?: [number, number];
  wide?: boolean;
}) {
  const rows = data.per_period ?? [];
  const empty = rows.every((r) => series.every((s) => !num(r[s.key])));
  return (
    <ChartCard
      title={title}
      takeaway={data.bucket === "week" ? `${takeaway} Grouped by week.` : takeaway}
      wide={wide}
      chart={<TimeChart data={chartRows(rows, data.bucket, series)} x="label" series={series} format={format} target={target} domain={domain} />}
      head={["Period", ...series.map((s) => s.label)]}
      rows={
        empty ? [] : rows.map((r) => [periodName(r.period, data.bucket), ...series.map((s) => (num(r[s.key]) === null ? "—" : format(num(r[s.key]) ?? 0)))])
      }
    />
  );
}

function RankCard({
  title,
  rows,
  value,
  label,
  format = String,
  color,
}: {
  title: string;
  rows: { name: string }[];
  value: string;
  label: string;
  format?: (v: number) => string;
  color?: ColorName;
}) {
  const data = rows.map((r) => ({ ...r, [value]: num((r as Record<string, unknown>)[value]) ?? 0 }));
  const first = data[0] as Record<string, unknown> | undefined;
  return (
    <ChartCard
      title={title}
      takeaway={first ? `${String(first.name)} leads with ${format(Number(first[value]))}.` : "Nothing yet in these dates."}
      chart={<RankChart data={data} value={value} format={format} color={color} />}
      head={["Name", label]}
      rows={data.map((r) => [r.name, format(Number((r as Record<string, unknown>)[value]))])}
    />
  );
}

function OrdersSection({ d }: { d: Data }) {
  const rows = d.per_period ?? [];
  const byHour = (d.by_hour as number[]) ?? [];
  const peak = byHour.indexOf(Math.max(...byHour));
  const outcomes = Object.entries((d.outcomes as Record<string, number>) ?? {}).sort((a, b) => b[1] - a[1]);
  const total = outcomes.reduce((t, [, n]) => t + n, 0);
  const hour = (h: number) => new Date(Date.UTC(2026, 0, 1, h)).toLocaleTimeString("en-US", { hour: "numeric", timeZone: "UTC" });
  return (
    <>
      <TimeCard
        wide
        title="Orders per period"
        data={d}
        takeaway={best(rows, "delivered", d.bucket, "Most delivered")}
        series={[
          { key: "delivered", label: "Delivered", color: "green", stack: "o" },
          { key: "stopped", label: "Cancelled or failed", color: "red", stack: "o" },
          { key: "open", label: "Still open", color: "blue", stack: "o" },
        ]}
      />
      <ChartCard
        title="Busy hours"
        takeaway={total ? `Busiest hour: ${hour(peak)} (${byHour[peak]} orders).` : "Nothing yet in these dates."}
        chart={
          <TimeChart data={byHour.map((n, h) => ({ label: hour(h), orders: n }))} x="label" series={[{ key: "orders", label: "Orders", color: "green" }]} />
        }
        head={["Hour", "Orders"]}
        rows={total ? byHour.map((n, h) => [hour(h), n]) : []}
      />
      <ChartCard
        title="How orders ended"
        takeaway={
          total ? `${Math.round((((d.outcomes as Record<string, number>).delivered ?? 0) / total) * 100)}% were delivered.` : "Nothing yet in these dates."
        }
        chart={
          <ShareChart
            data={outcomes.map(([status, n]) => ({
              name: orderStatus(status).label,
              value: n,
              color: (status === "delivered" ? "green" : ["cancelled", "rejected", "failed", "not_collected"].includes(status) ? "red" : "blue") as ColorName,
            }))}
          />
        }
        head={["Ended as", "Orders", "Share"]}
        rows={outcomes.map(([status, n]) => [orderStatus(status).label, n, `${Math.round((n / total) * 100)}%`])}
      />
      <ChartCard
        wide
        title="Busy days and hours"
        takeaway="Darker squares had more orders (Manila time)."
        chart={<HeatGrid heat={(d.heat as number[][]) ?? []} />}
        head={["Day", ...Array.from({ length: 24 }, (_, h) => String(h))]}
        rows={total ? ((d.heat as number[][]) ?? []).map((row, i) => [["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i], ...row]) : []}
      />
    </>
  );
}

function SalesSection({ d }: { d: Data }) {
  const rows = d.per_period ?? [];
  const split = (d.payment_split as Record<string, string>) ?? {};
  const cash = Number(split.cash ?? 0);
  const online = Number(split.online ?? 0);
  return (
    <>
      <TimeCard
        wide
        title="Sales per day"
        data={d}
        format={peso}
        takeaway={`${peso(sum(rows, "sales"))} in these dates. ${best(rows, "sales", d.bucket, "Best day", peso)}`}
        series={[
          { key: "sales", label: "Sales", color: "green", kind: "area" },
          { key: "avg_order_value", label: "Average order", color: "blue", kind: "line" },
        ]}
      />
      <RankCard title="Top shops by sales" rows={(d.top_shops as { name: string }[]) ?? []} value="sales" label="Sales" format={peso} />
      <ChartCard
        title="Cash or online"
        takeaway={cash + online ? `${Math.round((cash / (cash + online)) * 100)}% of sales were paid in cash.` : "Nothing yet in these dates."}
        chart={
          <ShareChart
            data={[
              { name: "Cash", value: cash, color: "green" },
              { name: "Online", value: online, color: "blue" },
            ]}
          />
        }
        head={["Paid by", "Sales"]}
        rows={
          cash + online
            ? [
                ["Cash", peso(cash)],
                ["Online", peso(online)],
              ]
            : []
        }
      />
      <TimeCard
        title="Discounts given"
        data={d}
        format={peso}
        takeaway={`${peso(sum(rows, "discounts"))} in discounts.`}
        series={[{ key: "discounts", label: "Discounts", color: "amber" }]}
      />
    </>
  );
}

function SpeedSection({ d }: { d: Data }) {
  const rows = d.per_period ?? [];
  const limit = Number(d.accept_limit ?? 0);
  const avgOf = (key: string) => {
    const values = rows.map((r) => num(r[key])).filter((v): v is number => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  return (
    <>
      <TimeCard
        wide
        title="How long each step takes"
        data={d}
        format={(v) => `${Math.round(v)} min`}
        takeaway={`On average: accept ${minutesText(avgOf("accept"))}, prepare ${minutesText(avgOf("prepare"))}, deliver ${minutesText(avgOf("deliver"))}.`}
        series={[
          { key: "accept", label: "Accept", color: "blue", kind: "line" },
          { key: "prepare", label: "Prepare", color: "amber", kind: "line" },
          { key: "deliver", label: "Deliver", color: "green", kind: "line" },
        ]}
      />
      <TimeCard
        title="Accepted in time"
        data={{ ...d, per_period: rows.map((r) => ({ ...r, in_time: num(r.in_time) === null ? null : Math.round((num(r.in_time) ?? 0) * 100) })) }}
        format={(v) => `${v}%`}
        target={{ value: 90, label: "Goal 90%" }}
        domain={[0, 100]}
        takeaway={`Shops have ${limit} minutes to accept.`}
        series={[{ key: "in_time", label: "In time", color: "green", kind: "line" }]}
      />
      <RankCard
        title="Slowest areas to deliver"
        rows={(d.slowest_areas as { name: string }[]) ?? []}
        value="minutes"
        label="Average"
        format={(v) => minutesText(v)}
        color="amber"
      />
    </>
  );
}

function DeliverySection({ d }: { d: Data }) {
  const rows = d.per_period ?? [];
  return (
    <>
      <TimeCard
        wide
        title="Deliveries and failures"
        data={d}
        takeaway={`${sum(rows, "delivered")} delivered, ${sum(rows, "failed")} failed.`}
        series={[
          { key: "delivered", label: "Delivered", color: "green" },
          { key: "failed", label: "Failed", color: "red" },
        ]}
      />
      <RankCard title="Riders with the most deliveries" rows={(d.top_riders as { name: string }[]) ?? []} value="deliveries" label="Deliveries" />
      <TimeCard
        title="Return fees"
        data={d}
        format={peso}
        takeaway={`${peso(sum(rows, "return_fees"))} in return fees.`}
        series={[{ key: "return_fees", label: "Return fees", color: "amber" }]}
      />
    </>
  );
}

function CustomersSection({ d }: { d: Data }) {
  const rows = d.per_period ?? [];
  const rate = num(d.repeat_rate);
  return (
    <TimeCard
      wide
      title="New and returning customers"
      data={d}
      takeaway={`${sum(rows, "new")} new customers. ${rate === null ? "" : `${Math.round(rate * 100)}% of customers ordered more than once.`}`}
      series={[
        { key: "new", label: "New", color: "blue", stack: "c" },
        { key: "returning", label: "Returning", color: "green", stack: "c" },
      ]}
    />
  );
}

function MoneySection({ d }: { d: Data }) {
  const rows = d.per_period ?? [];
  const bills = ((d.bills as { month: string; billed: string; collected: string }[]) ?? []).map((b) => ({
    period: b.month,
    label: new Date(`${b.month}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }),
    billed: Number(b.billed),
    collected: Number(b.collected),
  }));
  return (
    <>
      <TimeCard
        wide
        title="Fees and cash"
        data={d}
        format={peso}
        takeaway={`Openow fees ${peso(sum(rows, "openow_fees"))}, delivery fees ${peso(sum(rows, "delivery_fees"))}, cash collected ${peso(sum(rows, "cash_collected"))}.`}
        series={[
          { key: "openow_fees", label: "Openow fees", color: "green", kind: "line" },
          { key: "delivery_fees", label: "Delivery fees", color: "blue", kind: "line" },
          { key: "cash_collected", label: "Cash collected", color: "amber", kind: "line" },
        ]}
      />
      <ChartCard
        title="Bills: billed and collected"
        takeaway="The last 6 months, up to the end of these dates."
        chart={
          <TimeChart
            data={bills}
            x="label"
            format={peso}
            series={[
              { key: "billed", label: "Billed", color: "blue" },
              { key: "collected", label: "Collected", color: "green" },
            ]}
          />
        }
        head={["Month", "Billed", "Collected"]}
        rows={bills.some((b) => b.billed || b.collected) ? bills.map((b) => [b.label, peso(b.billed), peso(b.collected)]) : []}
      />
      <TimeCard
        title="Refunds"
        data={d}
        takeaway={`${sum(rows, "refunds")} orders refunded or due a refund.`}
        series={[{ key: "refunds", label: "Refunds", color: "red" }]}
      />
    </>
  );
}

const TYPE_COLORS: ColorName[] = ["red", "amber", "blue", "green", "muted", "ink"];

function TrustSection({ d }: { d: Data }) {
  const complaints = ((d.complaints as Row[]) ?? []).map((r) => ({ ...r }));
  const types = Object.keys(TYPES);
  const stars = (d.stars as Record<string, number>) ?? {};
  const totalStars = Object.values(stars).reduce((a, b) => a + b, 0);
  const count = complaints.reduce((t, r) => t + types.reduce((s, k) => s + (num(r[k]) ?? 0), 0), 0);
  return (
    <>
      <TimeCard
        wide
        title="Complaints by type"
        data={{ ...d, per_period: complaints }}
        takeaway={`${count} complaints in these dates.`}
        series={types.map((k, i) => ({ key: k, label: TYPES[k], color: TYPE_COLORS[i], stack: "t" }))}
      />
      <TimeCard
        title="Average rating"
        data={{ ...d, per_period: (d.ratings as Row[]) ?? [] }}
        format={(v) => `${v}★`}
        domain={[0, 5]}
        takeaway="Shown reviews only; hidden ones never count."
        series={[
          { key: "shop", label: "Shops", color: "green", kind: "line" },
          { key: "rider", label: "Riders", color: "blue", kind: "line" },
        ]}
      />
      <ChartCard
        title="Rating spread"
        takeaway={totalStars ? `${Math.round((((stars["4"] ?? 0) + (stars["5"] ?? 0)) / totalStars) * 100)}% gave 4 or 5 stars.` : "No reviews in these dates."}
        chart={<RankChart data={["5", "4", "3", "2", "1"].map((n) => ({ name: `${n}★`, reviews: stars[n] ?? 0 }))} value="reviews" />}
        head={["Stars", "Reviews"]}
        rows={totalStars ? ["5", "4", "3", "2", "1"].map((n) => [`${n}★`, stars[n] ?? 0]) : []}
      />
    </>
  );
}

function ShopsSection({ d }: { d: Data }) {
  const approved = (d.approved as Row[]) ?? [];
  return (
    <>
      <RankCard title="Orders by area" rows={(d.areas as { name: string }[]) ?? []} value="orders" label="Orders" />
      <RankCard title="Sales by area" rows={(d.areas as { name: string }[]) ?? []} value="sales" label="Sales" format={peso} color="blue" />
      <TimeCard
        title="Shops approved"
        data={{ ...d, per_period: approved }}
        takeaway={`${sum(approved, "shops")} new shops approved.`}
        series={[{ key: "shops", label: "Shops", color: "green" }]}
      />
      <RankCard title="Shops that undid a step most" rows={(d.undos as { name: string }[]) ?? []} value="undos" label="Undos" color="amber" />
    </>
  );
}

const VIEWS: Record<Exclude<Section, "overview">, (p: { d: Data }) => ReactNode> = {
  orders: OrdersSection,
  sales: SalesSection,
  speed: SpeedSection,
  delivery: DeliverySection,
  customers: CustomersSection,
  money: MoneySection,
  trust: TrustSection,
  shops: ShopsSection,
};

export function ReportSection({ section, query }: { section: Exclude<Section, "overview">; query: ChartQuery }) {
  const charts = useReportCharts(section, query);
  if (charts.isPending) return <Skeleton label="Loading the charts" lines={8} />;
  if (charts.isError) return <ErrorState message="This section could not be loaded." onRetry={() => void charts.refetch()} />;
  const View = VIEWS[section];
  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
      <View d={charts.data as Data} />
    </div>
  );
}

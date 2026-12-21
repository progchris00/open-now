"use client";

/**
 * UI4-9 Reports: one date range (and optionally one area), in the URL.
 * How orders ended, how fast shops accepted and prepared, how deliveries
 * went, whether the cash matched, and which shops undid the most. Every
 * figure comes from the server. UI23-4: sections on the left (Overview,
 * Orders, Sales, Speed, Delivery, Customers, Money, Complaints & ratings,
 * Shops & areas) with Recharts charts; Overview compares with the previous
 * period. Dates and Area sit in the bar above.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { dailyCsvUrl, usePageView, useDailyReport, useReport, useReportCharts } from "@/api/admin";
import { useAreas } from "@/api/catalog";
import { orderStatus } from "@/features/admin/ui/status";
import { cn } from "@/lib/cn";

import { adButton } from "../ui/button";
import { DayBars } from "../ui/DayBars";
import { Field, Select } from "../ui/field";
import { DateRangeInput } from "@/components/ui/date-range-input";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { PageHeader } from "../ui/page-header";
import { FilterRail, ShowFilter, StatTiles } from "../ui/tracker";
import { peso, ReportSection, type Section, SECTIONS } from "./sections";

export const MAX_DAYS = 366;

function iso(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** The range from the URL; defaults to the last 7 days. Problems in words. */
export function rangeOf(start: string | null, end: string | null, now = new Date()) {
  const valid = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
  const to = valid(end) ?? iso(now);
  const from = valid(start) ?? iso(new Date(Date.parse(to) - 6 * 86_400_000));
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const problem =
    days < 1 ? "The start is after the end." : days > MAX_DAYS ? `Pick at most ${MAX_DAYS} days.` : to > iso(now) ? "The end is in the future." : null;
  return { start: from, end: to, days, problem };
}

/** UI42-5: "Dec 1 to Dec 7, 2026"; the year once when shared, on both when not. */
export function rangeWords(start: string, end: string): string {
  const at = (iso: string) => new Date(`${iso}T12:00:00+08:00`);
  const md = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric" }).format(at(iso));
  const full = (iso: string) => `${md(iso)}, ${iso.slice(0, 4)}`;
  if (start === end) return full(start);
  return start.slice(0, 4) === end.slice(0, 4) ? `${md(start)} to ${full(end)}` : `${full(start)} to ${full(end)}`;
}

export function minutes(value: number | null): string {
  if (value === null) return "No data";
  return value < 60 ? `${Math.round(value)} min` : `${Math.floor(value / 60)} h ${Math.round(value % 60)} min`;
}

export function percent(value: number | null): string {
  return value === null ? "No data" : `${Math.round(value * 100)}%`;
}

const WIDTHS = ["w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-1/2", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-2.5">
      <dt>
        {label}
        {note && <span className="block text-sm text-ad-muted">{note}</span>}
      </dt>
      <dd className="ad-num font-semibold">{value}</dd>
    </div>
  );
}

/** UI23-5: the saved default range's start ("7", "30", "90" days or "month"). */
export function startFor(range: string | undefined, now = new Date()): string | null {
  if (!range || range === "7") return null;
  if (range === "month") return iso(new Date(now.getFullYear(), now.getMonth(), 1));
  return iso(new Date(now.getTime() - (Number(range) - 1) * 86_400_000));
}

/** "▲ 20% vs previous", good or bad by what the figure means (not by the sign). */
export function change(now: number | null, before: number | null, better: "up" | "down"): { text: string; tone: "good" | "bad" } | null {
  if (now === null || before === null || before === 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: "Same as previous", tone: "good" };
  const up = pct > 0;
  return { text: `${up ? "▲" : "▼"} ${Math.abs(pct)}% vs previous`, tone: up === (better === "up") ? "good" : "bad" };
}

type Totals = {
  orders: number;
  sales: string;
  avg_order_value: string | null;
  delivery_minutes: number | null;
  cancelled_share: number | null;
  new_customers: number;
};

function OverviewTiles({ query, compare }: { query: { start: string; end: string; area?: number }; compare: boolean }) {
  const charts = useReportCharts("overview", { ...query, compare });
  const data = charts.data as { totals: Totals; previous: Totals | null } | undefined;
  const now = data?.totals;
  const before = data?.previous ?? null;
  const n = (v: string | number | null | undefined) => (v === null || v === undefined ? null : Number(v));
  const tile = (key: keyof Totals, label: string, value: string, better: "up" | "down") => {
    const delta = before ? change(n(now?.[key]), n(before[key]), better) : null;
    return { key, label, value, sub: delta?.text, tone: delta?.tone === "bad" ? ("amber" as const) : ("plain" as const) };
  };
  if (charts.isError) return <ErrorState message="The totals could not be loaded." onRetry={() => void charts.refetch()} />;
  return (
    <StatTiles
      label="This period at a glance"
      columns={3}
      loading={charts.isPending}
      tiles={
        now
          ? [
              tile("orders", "Orders", String(now.orders), "up"),
              tile("sales", "Sales", peso(Number(now.sales)), "up"),
              tile("avg_order_value", "Average order", now.avg_order_value === null ? "No data" : peso(Number(now.avg_order_value)), "up"),
              tile("delivery_minutes", "Average delivery", minutes(now.delivery_minutes), "down"),
              tile("cancelled_share", "Cancelled or failed", percent(now.cancelled_share), "down"),
              tile("new_customers", "New customers", String(now.new_customers), "up"),
            ]
          : []
      }
    />
  );
}

export function ReportsDesk() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // UI23-5: no dates / section / compare in the URL → this admin's saved view.
  const view = usePageView("reports");
  const range = rangeOf(params.get("start") ?? startFor(view?.range), params.get("end"));
  const area = Number(params.get("area")) || undefined;
  const areas = useAreas();
  const query = { start: range.start, end: range.end, ...(area ? { area } : {}) };
  const report = useReport(query);
  const daily = useDailyReport(query);
  const go = (key: string, value: string) => {
    const query = new URLSearchParams(params.toString());
    if (value) query.set(key, value);
    else query.delete(key);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };
  const data = range.problem ? undefined : report.data;
  const rawSection = params.get("section") ?? view?.section ?? "";
  const section: Section = SECTIONS.some((x) => x.value === rawSection) ? (rawSection as Section) : "overview";
  const compare = params.has("compare") ? params.get("compare") !== "0" : view?.compare !== false;
  const statuses = data ? Object.entries(data.by_status).sort((a, b) => b[1] - a[1]) : [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Reports"
        description="How orders went over a period: speed, endings and cash, per day."
        actions={
          !range.problem && (
            <a className={adButton({ variant: "secondary" })} href={dailyCsvUrl(query)} download>
              Download CSV
            </a>
          )
        }
      />
      <FilterRail
        filters={
          <ShowFilter
            label="Report"
            value={section}
            onChange={(next) => go("section", next === "overview" ? "" : next)}
            options={SECTIONS.map((x) => ({ value: x.value, label: x.label }))}
          />
        }
        bar={
          <>
            {/* UI22-0: one range field; at most a year (the report's limit). */}
            <Field label="Dates" className="w-full sm:w-72">
              <DateRangeInput
                tone="admin"
                maxDays={366}
                from={range.start}
                to={range.end}
                onChange={(start, end) => {
                  const query = new URLSearchParams(params.toString());
                  if (start) query.set("start", start);
                  else query.delete("start");
                  if (end) query.set("end", end);
                  else query.delete("end");
                  router.replace(`${pathname}?${query.toString()}`, { scroll: false });
                }}
              />
            </Field>
            <Field label="Area">
              <Select value={String(area ?? "")} onChange={(e) => go("area", e.target.value)}>
                <option value="">All areas</option>
                {areas.data?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex min-h-10 shrink-0 items-center gap-2 self-end text-sm font-semibold whitespace-nowrap">
              <input type="checkbox" className="size-4 accent-ad-green" checked={compare} onChange={(e) => go("compare", e.target.checked ? "" : "0")} />
              Compare with the previous period
            </label>
          </>
        }
      >
        {range.problem && (
          <p role="alert" className="text-ad-red">
            {range.problem}
          </p>
        )}
        {!range.problem && section !== "overview" && <ReportSection section={section} query={query} />}
        {!range.problem && section === "overview" && <OverviewTiles query={query} compare={compare} />}
        {section === "overview" && (
          <>
            {range.problem ? null : report.isPending ? (
              <Skeleton label="Loading the report" lines={8} />
            ) : report.isError ? (
              <ErrorState message="The report could not be loaded." onRetry={() => void report.refetch()} />
            ) : data && data.orders === 0 ? (
              <EmptyState title={`No orders from ${rangeWords(range.start, range.end)}.`} />
            ) : data ? (
              <div className="grid gap-8 lg:grid-cols-2">
                <section aria-labelledby="per-day" className="grid content-start gap-3 lg:col-span-2">
                  <h2 id="per-day" className="text-[19px] font-bold">
                    Orders per day
                  </h2>
                  {daily.data ? (
                    <DayBars rows={daily.data} caption={`${range.start} to ${range.end}`} />
                  ) : daily.isError ? (
                    <p className="text-ad-muted">The daily numbers could not be loaded.</p>
                  ) : (
                    <Skeleton label="Loading orders per day" lines={3} />
                  )}
                </section>
                <section aria-labelledby="ended" className="grid content-start gap-3">
                  <h2 id="ended" className="text-[19px] font-bold">
                    How {data.orders} orders ended
                  </h2>
                  <table className="w-full">
                    <caption className="sr-only">Orders by status</caption>
                    <thead className="sr-only">
                      <tr>
                        <th scope="col">Status</th>
                        <th scope="col">Orders</th>
                        <th scope="col">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statuses.map(([status, count]) => {
                        const share = count / data.orders;
                        const bad = ["rejected", "cancelled", "failed", "not_collected"].includes(status);
                        return (
                          <tr key={status} className="border-b border-ad-line last:border-0">
                            <th scope="row" className="py-2 pr-3 text-left font-medium">
                              {orderStatus(status).label}
                            </th>
                            <td className="ad-num w-12 py-2 pr-3 text-right font-semibold">{count}</td>
                            <td className="w-1/2 py-2">
                              <span className="flex items-center gap-2">
                                <span aria-hidden="true" className="h-2 flex-1 rounded-full bg-ad-line">
                                  <span className={cn("block h-full rounded-full", bad ? "bg-ad-red" : "bg-ad-green", WIDTHS[Math.round(share * 10)])} />
                                </span>
                                <span className="ad-num w-10 text-right text-sm text-ad-muted">{Math.round(share * 100)}%</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
                <section aria-labelledby="speed" className="grid content-start gap-3">
                  <h2 id="speed" className="text-[19px] font-bold">
                    Speed and cash
                  </h2>
                  <dl className="divide-y divide-ad-line rounded-xl border border-ad-line bg-ad-surface">
                    <Figure label="Shops accept in" value={minutes(data.acceptance.average_minutes)} note="On average" />
                    <Figure label="Accepted in time" value={percent(data.acceptance.share_in_time)} />
                    <Figure label="Preparing takes" value={minutes(data.preparation.average_minutes)} note="On average" />
                    <Figure label="Delivery takes" value={minutes(data.delivery.average_minutes)} note="Pickup to door, on average" />
                    <Figure label="Failed deliveries" value={String(data.delivery.failed)} />
                    <Figure label="Delivered with matching cash" value={String(data.cash.delivered_with_matching_cash)} />
                    <Figure label="Open cash problems" value={String(data.cash.open_cash_problems)} />
                  </dl>
                </section>
                {data.undos.length > 0 && (
                  <section aria-labelledby="undos" className="grid content-start gap-3 lg:col-span-2">
                    <h2 id="undos" className="text-[19px] font-bold">
                      Shops that undid a step most
                    </h2>
                    <ol className="grid gap-1">
                      {data.undos.map((u) => (
                        <li key={u.shop_id} className="flex justify-between gap-4 border-b border-ad-line py-1.5">
                          <span>{u.shop}</span>
                          <span className="ad-num font-semibold">{u.count}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </div>
            ) : null}
          </>
        )}
      </FilterRail>
    </div>
  );
}

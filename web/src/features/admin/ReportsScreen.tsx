"use client";

/**
 * A8 Reports (S4-09.2): the pilot's four measures (acceptance, preparation,
 * delivery, cash collection) for a period and an area.
 * UI3-9: period presets in the header, the four measures as headline tiles,
 * orders by status as a sorted bar list titled with its finding, and undone
 * steps by shop, most first.
 */
import { useState } from "react";

import { useReport } from "@/api/admin";
import { useAreas } from "@/api/catalog";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { BarList } from "./ui/BarList";
import { PageHeader } from "./ui/PageHeader";
import { StatTile } from "./ui/StatTile";
import { orderStatus } from "./ui/status";

function iso(day: Date): string {
  return day.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function minutes(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${value} min`;
}

type Preset = "today" | "week" | "month" | "last";

const PRESETS: [Preset, string][] = [
  ["today", "Today"],
  ["week", "7 days"],
  ["month", "This month"],
  ["last", "Last month"],
];

function rangeOf(preset: Preset, now = new Date()): [string, string] {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case "today":
      return [iso(now), iso(now)];
    case "week":
      return [iso(new Date(y, m, now.getDate() - 6)), iso(now)];
    case "month":
      return [iso(new Date(y, m, 1)), iso(now)];
    case "last":
      return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
  }
}

function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid content-start gap-4 rounded-card border border-line bg-surface p-5 xl:p-6">
      <h2 id={id} className="text-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ReportsScreen() {
  const [preset, setPreset] = useState<Preset | null>("month");
  const [[start, end], setRange] = useState(() => rangeOf("month"));
  const [area, setArea] = useState("");
  const areas = useAreas();
  const report = useReport({ start, end, ...(area ? { area: Number(area) } : {}) });
  const data = report.data;
  const delivered = data?.by_status.delivered ?? 0;
  const matchedShare = delivered ? Math.round(((data?.cash.delivered_with_matching_cash ?? 0) / delivered) * 100) : null;
  const deliveredShare = data?.orders ? Math.round((delivered / data.orders) * 100) : null;

  return (
    <section aria-labelledby="reports-heading" className="grid gap-6">
      <PageHeader
        title={<span id="reports-heading">Reports</span>}
        description="How the pilot is doing: acceptance, preparation, delivery and cash, for a period and an area."
      >
        <div className="flex flex-wrap items-end gap-3">
          <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
            {PRESETS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={preset === value}
                onClick={() => {
                  setPreset(value);
                  setRange(rangeOf(value));
                }}
                className={cn(
                  "h-11 rounded-full border px-3.5 text-sm font-bold",
                  preset === value ? "border-brand bg-brand text-surface" : "border-line bg-surface hover:bg-canvas",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Field label="From">
            <Input
              type="date"
              value={start}
              onChange={(e) => {
                setPreset(null);
                setRange([e.target.value, end]);
              }}
            />
          </Field>
          <Field label="To">
            <Input
              type="date"
              value={end}
              onChange={(e) => {
                setPreset(null);
                setRange([start, e.target.value]);
              }}
            />
          </Field>
          <Field label="Area">
            <Select value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">All areas</option>
              {areas.data?.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </PageHeader>
      {report.isPending && <LoadingState skeleton />}
      {report.isError && <ErrorState message="The report could not be made." onRetry={() => void report.refetch()} />}
      {data && (
        <>
          <div role="group" aria-label="Headline measures" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatTile
              label="Acceptance"
              value={minutes(data.acceptance.average_minutes)}
              hint={
                data.acceptance.share_in_time === null
                  ? "No accepted orders"
                  : `${Math.round(data.acceptance.share_in_time * 100)}% in time`
              }
            />
            <StatTile label="Preparation" value={minutes(data.preparation.average_minutes)} hint="Accepted to Ready" />
            <StatTile label="Delivery" value={minutes(data.delivery.average_minutes)} hint={`${data.delivery.failed} failed deliveries`} />
            <StatTile
              label="Cash matched"
              value={`${data.cash.delivered_with_matching_cash} of ${delivered}`}
              hint={
                <>
                  <span className="block">{matchedShare === null ? "No delivered orders" : `${matchedShare}% of delivered orders`}</span>
                  <span className="block">{data.cash.open_cash_problems} open cash problems</span>
                </>
              }
            />
          </div>
          <p className="text-muted">{data.orders} orders in the period.</p>
          <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
            <Panel
              id="status-chart"
              title={deliveredShare === null ? "No orders in the period" : `${deliveredShare}% of orders were delivered`}
            >
              {data.orders > 0 && (
                <BarList
                  label="Orders by status"
                  bars={Object.entries(data.by_status).map(([status, count]) => ({ label: orderStatus(status).label, value: count }))}
                />
              )}
            </Panel>
            <Panel id="undo-chart" title="Undone order steps">
              {data.undos.length === 0 ? (
                <p className="text-muted">No shop undid a step in the period.</p>
              ) : (
                <BarList
                  label="Undone order steps by shop"
                  bars={data.undos.map((row) => ({ label: row.shop, value: row.count }))}
                />
              )}
            </Panel>
          </div>
        </>
      )}
    </section>
  );
}

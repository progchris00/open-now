"use client";

/**
 * A8 Reports (S4-09.2): the pilot's four measures (acceptance, preparation,
 * delivery, cash collection) for a period and an area.
 */
import { useState } from "react";

import { useReport } from "@/api/admin";
import { useAreas } from "@/api/catalog";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";

function iso(day: Date): string {
  return day.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function minutes(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${value} min`;
}

export function ReportsScreen() {
  const today = new Date();
  const [start, setStart] = useState(iso(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [end, setEnd] = useState(iso(today));
  const [area, setArea] = useState("");
  const areas = useAreas();
  const report = useReport({ start, end, ...(area ? { area: Number(area) } : {}) });
  const delivered = report.data?.by_status.delivered ?? 0;

  return (
    <section aria-labelledby="reports-heading" className="grid gap-4">
      <h1 id="reports-heading" className="text-2xl font-bold">
        Reports
      </h1>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From">
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="To">
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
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
      {report.isPending && <LoadingState />}
      {report.isError && <ErrorState message="The report could not be made." />}
      {report.data && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Card className="grid gap-1">
            <h2 className="font-bold">Acceptance</h2>
            <p className="text-2xl font-bold">{minutes(report.data.acceptance.average_minutes)}</p>
            <p className="text-muted">
              {report.data.acceptance.share_in_time === null
                ? "No accepted orders"
                : `${Math.round(report.data.acceptance.share_in_time * 100)}% in time`}
            </p>
          </Card>
          <Card className="grid gap-1">
            <h2 className="font-bold">Preparation</h2>
            <p className="text-2xl font-bold">{minutes(report.data.preparation.average_minutes)}</p>
            <p className="text-muted">Accepted to Ready</p>
          </Card>
          <Card className="grid gap-1">
            <h2 className="font-bold">Delivery</h2>
            <p className="text-2xl font-bold">{minutes(report.data.delivery.average_minutes)}</p>
            <p className="text-muted">{report.data.delivery.failed} failed deliveries</p>
          </Card>
          <Card className="grid gap-1">
            <h2 className="font-bold">Cash collection</h2>
            <p className="text-2xl font-bold">
              {report.data.cash.delivered_with_matching_cash} of {delivered} delivered
            </p>
            <p className="text-muted">{report.data.cash.open_cash_problems} open cash problems</p>
          </Card>
        </div>
      )}
      {report.data && <p className="text-muted">{report.data.orders} orders in the period.</p>}
      {report.data && (
        <Card className="grid gap-2">
          <h2 className="font-bold">Undone order steps</h2>
          {report.data.undos.length === 0 ? (
            <p className="text-muted">No shop undid a step in the period.</p>
          ) : (
            <ul aria-label="Undone order steps by shop" className="grid gap-1">
              {report.data.undos.map((row) => (
                <li key={row.shop_id} className="flex justify-between gap-2">
                  <span>{row.shop}</span>
                  <span className="font-bold">{row.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </section>
  );
}

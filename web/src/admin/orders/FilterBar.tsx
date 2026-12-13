"use client";

/**
 * UI13-3: the Orders filter bar, built from Settings → Orders filters (which
 * filters, in what order). A filter that is hidden but still set in the
 * address stays applied and shows a chip, so it is never silently in force.
 */
import { X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useAdminAreas, useAdminRiders, useAdminShops } from "@/api/admin";

import { Field, Input, Select } from "../ui/field";
import { DateInput } from "@/components/ui/date-input";
import { DATES, ORDER_FILTER_LABELS, ORDER_FILTER_PARAMS, type OrderFilterKey, STATUS_OPTIONS } from "./filters";

type Props = {
  shown: OrderFilterKey[];
  params: URLSearchParams;
  set: (updates: Record<string, string>) => void;
};

const peso = (v: string) => `₱${Number(v).toLocaleString("en-PH")}`;

/** A text box that only changes the address when the admin is done typing. */
function Committed({ label, type, value, onCommit }: { label: string; type: "number" | "date"; value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <Field label={label}>
      <Input
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        min={type === "number" ? 0 : undefined}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className={type === "number" ? "w-28" : undefined}
      />
    </Field>
  );
}

export function activeFilters(params: URLSearchParams): OrderFilterKey[] {
  return (Object.keys(ORDER_FILTER_PARAMS) as OrderFilterKey[]).filter((k) => ORDER_FILTER_PARAMS[k].some((p) => params.get(p)));
}

type Named = { id: number; name?: string }[] | undefined;
export type Lookups = { areas?: Named; shops?: Named; riders?: Named };

/** One filter in words, e.g. "Kalibo" for area=1 (chips and the export confirm). */
export function describeFilter(k: OrderFilterKey, params: URLSearchParams, { areas, shops, riders }: Lookups): string {
  const get = (key: string) => params.get(key) ?? "";
  switch (k) {
    case "date":
      return DATES.find(([v]) => v === get("date"))?.[1] ?? get("date");
    case "status":
      return get("status")
        .split(",")
        .map((s) => STATUS_OPTIONS.find(([v]) => v === s)?.[1] ?? s)
        .join(", ");
    case "area":
      return areas?.find((a) => String(a.id) === get("area"))?.name ?? `#${get("area")}`;
    case "shop":
      return shops?.find((s) => String(s.id) === get("shop"))?.name ?? `#${get("shop")}`;
    case "rider":
      return get("rider") === "none" ? "No rider" : riders?.find((r) => String(r.id) === get("rider"))?.name ?? `#${get("rider")}`;
    case "payment":
      return get("payment") === "online" ? "Online" : "Cash on delivery";
    case "problem":
      return "Has a problem";
    case "discount":
      return get("discount") === "1" ? "Yes" : "No";
    case "total":
      return [get("total_min") && `from ${peso(get("total_min"))}`, get("total_max") && `to ${peso(get("total_max"))}`].filter(Boolean).join(" ");
    case "delivered":
      return [get("delivered_from") && `from ${get("delivered_from")}`, get("delivered_to") && `to ${get("delivered_to")}`].filter(Boolean).join(" ");
  }
}

/** Every set filter as "Label: value" (the export confirm). */
export function filterWords(params: URLSearchParams, lookups: Lookups): string[] {
  return activeFilters(params).map((k) => (k === "problem" ? "Has a problem" : `${ORDER_FILTER_LABELS[k]}: ${describeFilter(k, params, lookups)}`));
}

export function FilterBar({ shown, params, set }: Props) {
  const get = (key: string) => params.get(key) ?? "";
  const active = activeFilters(params);
  const needs = (k: OrderFilterKey) => shown.includes(k) || active.includes(k);
  const areas = useAdminAreas();
  const riders = useAdminRiders();
  const shops = useAdminShops(needs("shop"));

  const describe = (k: OrderFilterKey) => describeFilter(k, params, { areas: areas.data, shops: shops.data, riders: riders.data });

  const control = (k: OrderFilterKey) => {
    switch (k) {
      case "date":
        return (
          <Field key={k} label="Date">
            <Select value={get("date")} onChange={(e) => set({ date: e.target.value })}>
              {DATES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        );
      case "status":
        return (
          <Field key={k} label="Status">
            <Select value={get("status")} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Any status</option>
              {STATUS_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        );
      case "area":
        return (
          <Field key={k} label="Area">
            <Select value={get("area")} onChange={(e) => set({ area: e.target.value })}>
              <option value="">Every area</option>
              {(areas.data ?? []).map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        );
      case "shop":
        return (
          <Field key={k} label="Shop">
            <Select value={get("shop")} onChange={(e) => set({ shop: e.target.value })}>
              <option value="">Every shop</option>
              {(shops.data ?? []).map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        );
      case "rider":
        return (
          <Field key={k} label="Rider">
            <Select value={get("rider")} onChange={(e) => set({ rider: e.target.value })}>
              <option value="">Any rider</option>
              <option value="none">No rider</option>
              {(riders.data ?? [])
                .filter((r) => r.status === "approved")
                .map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.name || `Rider #${r.id}`}
                  </option>
                ))}
            </Select>
          </Field>
        );
      case "payment":
        return (
          <Field key={k} label="Payment">
            <Select value={get("payment")} onChange={(e) => set({ payment: e.target.value })}>
              <option value="">Any payment</option>
              <option value="cod">Cash on delivery</option>
              <option value="online">Online</option>
            </Select>
          </Field>
        );
      case "discount":
        return (
          <Field key={k} label="Senior/PWD">
            <Select value={get("discount")} onChange={(e) => set({ discount: e.target.value })}>
              <option value="">Any</option>
              <option value="1">Yes</option>
              <option value="0">No</option>
            </Select>
          </Field>
        );
      case "total":
        return (
          <div key={k} className="flex items-end gap-2">
            <Committed label="Total from" type="number" value={get("total_min")} onCommit={(v) => set({ total_min: v })} />
            <Committed label="Total to" type="number" value={get("total_max")} onCommit={(v) => set({ total_max: v })} />
          </div>
        );
      case "delivered":
        return (
          <div key={k} className="flex items-end gap-2">
            <Field label="Delivered from">
              <DateInput tone="admin" value={get("delivered_from")} max={get("delivered_to") || undefined} rangeEnd={get("delivered_to")} onChange={(v) => set({ delivered_from: v })} />
            </Field>
            <Field label="Delivered to">
              <DateInput tone="admin" value={get("delivered_to")} min={get("delivered_from") || undefined} rangeStart={get("delivered_from")} onChange={(v) => set({ delivered_to: v })} />
            </Field>
          </div>
        );
      case "problem":
        return (
          <label key={k} className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={get("problem") === "1"}
              onChange={(e) => set({ problem: e.target.checked ? "1" : "" })}
              className="size-4 accent-[var(--ad-green)]"
            />
            Has a problem
          </label>
        );
    }
  };

  const hiddenActive = active.filter((k) => !shown.includes(k));
  return (
    <>
      {shown.map(control)}
      {shown.length === 0 && (
        <Link href="/admin/settings?section=orders-page&tab=filters" className="min-h-10 content-center text-sm font-semibold text-ad-green hover:underline">
          Add filters in Settings
        </Link>
      )}
      {hiddenActive.length > 0 && (
        <div className="flex basis-full flex-wrap items-center gap-2" aria-label="Filters set but not in your bar" role="group">
          {hiddenActive.map((k) => (
            <span key={k} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-ad-line bg-ad-raised pl-3 pr-1 text-sm">
              <span className="text-ad-muted">{ORDER_FILTER_LABELS[k]}:</span> {describe(k)}
              <button
                type="button"
                aria-label={`Clear ${ORDER_FILTER_LABELS[k]} filter`}
                title={`Clear ${ORDER_FILTER_LABELS[k]} filter`}
                onClick={() => set(Object.fromEntries(ORDER_FILTER_PARAMS[k].map((p) => [p, ""])))}
                className="grid size-7 place-content-center rounded-full text-ad-muted hover:bg-ad-surface hover:text-ad-red"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

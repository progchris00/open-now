"use client";

/**
 * UI13-2 Settings → Tables: rows per page for this admin. A default, the
 * sizes the pager offers, and an optional size for each table. Saved on the
 * server, so it follows the admin to another device.
 */
import { useState } from "react";

import { type TablesPref, useSetTablesPref, useTablesPref } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { Select } from "../ui/field";
import { ErrorState, Skeleton } from "../ui/states";
import { clearPicks, DEFAULT_TABLE_PREFS, ROW_SIZES } from "../ui/tablePrefs";
import { useToast } from "../ui/toast";

/** The admin tables, by the key their pager saves under. */
export const ADMIN_TABLES: { key: string; label: string }[] = [
  { key: "orders", label: "Orders" },
  { key: "people", label: "People" },
  { key: "shops-today", label: "Shops today" },
  { key: "shop-income", label: "Shop income and bills" },
  { key: "bills", label: "Bills" },
  { key: "online-payments-that-need-you", label: "Online payments" },
  { key: "cash-problems", label: "Cash problems" },
  { key: "complaints", label: "Complaints" },
  { key: "items-going-back-to-shops", label: "Items going back to shops" },
  { key: "reviews", label: "Reviews" },
  { key: "blocked-numbers", label: "Blocked numbers" },
  { key: "audit-log", label: "Audit log" },
];

function Editor({ saved }: { saved: TablesPref }) {
  const [pref, setPref] = useState<TablesPref>(saved);
  const save = useSetTablesPref();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const dirty = JSON.stringify(pref) !== JSON.stringify(saved);

  const toggle = (n: number) =>
    setPref((p) => {
      const sizes = p.sizes.includes(n) ? p.sizes.filter((x) => x !== n) : [...p.sizes, n].sort((a, b) => a - b);
      // A table whose size is no longer offered goes back to the default.
      const tables = Object.fromEntries(Object.entries(p.tables).filter(([, v]) => sizes.includes(v)));
      return { ...p, sizes, tables };
    });
  const setTable = (key: string, value: string) =>
    setPref((p) => {
      const tables = { ...p.tables };
      if (value) tables[key] = Number(value);
      else delete tables[key];
      return { ...p, tables };
    });
  const send = (body: TablesPref, done: string) =>
    save.mutate(body, {
      onSuccess: (data) => {
        setPref(data);
        toast(done);
      },
      onError: (error) => toast(errorMessage(error, "Rows per page could not be saved.")),
    });
  const reset = async () => {
    const answer = await confirm({
      title: "Reset rows per page to the default?",
      body: "Every table goes back to 10 rows, and sizes picked in this browser are forgotten.",
      confirmLabel: "Reset",
    });
    if (!answer.ok) return;
    clearPicks();
    send({ ...DEFAULT_TABLE_PREFS, tables: {} }, "Rows per page reset.");
  };

  return (
    <section aria-labelledby="tables-choices" className="grid gap-5 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div>
        <h2 id="tables-choices" className="text-[19px] font-bold">
          Tables
        </h2>
        <p className="text-ad-muted">How many rows each table shows per page. Only you see this choice.</p>
      </div>
      <fieldset aria-label="Sizes offered" className="grid gap-2">
        <legend className="mb-1 font-semibold">Sizes offered in the pager</legend>
        <div className="flex flex-wrap gap-1">
          {ROW_SIZES.map((n) => {
            const on = pref.sizes.includes(n);
            return (
              <label key={n} className="ad-num flex min-h-10 items-center gap-2 rounded-lg px-3 hover:bg-ad-raised">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={on && (n === pref.default || pref.sizes.length === 1)}
                  onChange={() => toggle(n)}
                  className="size-4 accent-[var(--ad-green)]"
                />
                {n}
              </label>
            );
          })}
        </div>
        <p className="text-sm text-ad-muted">The default size stays ticked.</p>
      </fieldset>
      <label className="grid max-w-xs gap-1">
        <span className="font-semibold">Default rows per page</span>
        <Select value={pref.default} onChange={(e) => setPref((p) => ({ ...p, default: Number(e.target.value) }))}>
          {pref.sizes.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </label>
      <div className="grid gap-2">
        <h3 className="font-semibold">Each table</h3>
        <ul className="grid gap-x-6 gap-y-1 xl:grid-cols-2">
          {ADMIN_TABLES.map((t) => (
            <li key={t.key} className="grid grid-cols-[minmax(0,1fr)_11rem] items-center gap-3 rounded-lg px-2 py-1 hover:bg-ad-raised">
              <label htmlFor={`rows-${t.key}`}>{t.label}</label>
              <Select
                id={`rows-${t.key}`}
                aria-label={`Rows per page for ${t.label}`}
                value={pref.tables[t.key] ?? ""}
                onChange={(e) => setTable(t.key, e.target.value)}
              >
                <option value="">Default ({pref.default})</option>
                {pref.sizes.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={save.isPending || !dirty} onClick={() => send(pref, "Rows per page saved.")}>
          Save
        </Button>
        <Button variant="secondary" disabled={save.isPending} onClick={() => void reset()}>
          Reset to default
        </Button>
        {dirty && (
          <span className="flex items-center gap-1.5 text-sm text-ad-muted">
            <span aria-hidden="true" className="size-2 rounded-full bg-ad-amber" />
            Unsaved changes
          </span>
        )}
      </div>
    </section>
  );
}

export function TablesChoices() {
  const pref = useTablesPref();
  if (pref.isPending) return <Skeleton label="Loading your rows per page" lines={4} />;
  if (pref.isError) return <ErrorState message="Rows per page could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Editor saved={pref.data} />;
}

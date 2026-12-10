"use client";

/**
 * UI11-5 Settings → Orders table: which columns show, in what order and
 * under what name. Order # stays first; Order # and Status can be renamed
 * but not removed. Add a column from the allowed list. Per admin.
 */
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useState } from "react";

import { type OrderColumnPref, useOrdersTable, useSetOrdersTable } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { DEFAULT_ORDER_COLUMNS, FIXED_COLUMNS, ORDER_COLUMN_KEYS, ORDER_COLUMN_LABELS } from "../orders/columns";
import { Button, IconButton } from "../ui/button";
import { Select } from "../ui/field";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const nameOf = (key: string) => (key === "id" ? "Order #" : ORDER_COLUMN_LABELS[key] ?? key);

function Editor({ saved }: { saved: OrderColumnPref[] }) {
  const [rows, setRows] = useState<OrderColumnPref[]>(saved);
  const [adding, setAdding] = useState("");
  const save = useSetOrdersTable();
  const toast = useToast();
  const left = ORDER_COLUMN_KEYS.filter((k) => !rows.some((r) => r.key === k));
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 1 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  return (
    <section aria-labelledby="orders-table" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div>
        <h2 id="orders-table" className="text-[19px] font-bold">
          Orders table
        </h2>
        <p className="text-ad-muted">The columns on the Orders page, their order and their names. Only you see this choice.</p>
      </div>
      <ul aria-label="Columns shown" className="grid gap-1">
        {rows.map((row, i) => {
          const fixed = FIXED_COLUMNS.includes(row.key);
          return (
            <li key={row.key} className="flex flex-wrap items-center gap-2 rounded-lg bg-ad-raised px-2 py-1.5">
              <span className="w-28 shrink-0 text-sm text-ad-muted">{nameOf(row.key)}</span>
              <input
                aria-label={`Name for ${nameOf(row.key)}`}
                placeholder={ORDER_COLUMN_LABELS[row.key]}
                maxLength={24}
                value={row.label ?? ""}
                onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, label: e.target.value } : r)))}
                className="min-h-9 min-w-0 flex-1 rounded-md border border-ad-line bg-ad-surface px-2 text-sm"
              />
              <span className="flex gap-0.5">
                <IconButton label={`Move ${nameOf(row.key)} up`} className="size-8 disabled:opacity-40" disabled={i <= 1} onClick={() => move(i, -1)}>
                  <ArrowUp aria-hidden="true" className="size-4" />
                </IconButton>
                <IconButton
                  label={`Move ${nameOf(row.key)} down`}
                  className="size-8 disabled:opacity-40"
                  disabled={i === 0 || i === rows.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown aria-hidden="true" className="size-4" />
                </IconButton>
                {!fixed && (
                  <IconButton label={`Remove ${nameOf(row.key)}`} className="size-8 text-ad-muted hover:text-ad-red" onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {left.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-semibold">
            Add a column
            <Select value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">Choose…</option>
              {left.map((key) => (
                <option key={key} value={key}>
                  {ORDER_COLUMN_LABELS[key]}
                </option>
              ))}
            </Select>
          </label>
          <Button
            variant="secondary"
            disabled={!adding}
            onClick={() => {
              setRows([...rows, { key: adding }]);
              setAdding("");
            }}
          >
            Add
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate(
              rows.map((r) => {
                const label = r.label?.trim();
                return label && label !== ORDER_COLUMN_LABELS[r.key] ? { key: r.key, label } : { key: r.key };
              }),
              {
                onSuccess: () => toast("Columns saved."),
                onError: (error) => toast(errorMessage(error, "The columns could not be saved.")),
              },
            )
          }
        >
          Save columns
        </Button>
        <Button variant="secondary" onClick={() => setRows(DEFAULT_ORDER_COLUMNS.map((key) => ({ key })))}>
          Reset to default
        </Button>
      </div>
    </section>
  );
}

export function OrdersTableChoices() {
  const pref = useOrdersTable();
  if (pref.isPending) return <Skeleton label="Loading your columns" lines={4} />;
  if (pref.isError) return <ErrorState message="Your columns could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Editor saved={pref.data.columns as OrderColumnPref[]} />;
}

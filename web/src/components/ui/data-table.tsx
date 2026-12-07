"use client";

/**
 * UI2: one table for admin lists: sort by a column, search, page, and an
 * empty state. Wide tables scroll inside their card, never the page.
 */
import { type ReactNode, useMemo, useState } from "react";

import { cn } from "@/lib/cn";

import { Button } from "./button";
import { Input } from "./field";
import { EmptyState } from "./states";

export type Column<Row> = {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Value to sort by; columns without it don't sort. */
  sortBy?: (row: Row) => string | number;
  align?: "left" | "right";
};

type Props<Row> = {
  caption: string;
  rows: Row[];
  columns: Column<Row>[];
  rowKey: (row: Row) => string | number;
  rowLabel?: (row: Row) => string;
  /** Text searched by the search box; no box without it. */
  searchText?: (row: Row) => string;
  pageSize?: number;
  empty: string;
};

export function DataTable<Row>({
  caption,
  rows,
  columns,
  rowKey,
  rowLabel,
  searchText,
  pageSize = 20,
  empty,
}: Props<Row>) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: string; down: boolean } | null>(null);
  const [page, setPage] = useState(0);

  const shown = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    let list = searchText && wanted ? rows.filter((row) => searchText(row).toLowerCase().includes(wanted)) : rows;
    const column = columns.find((item) => item.key === sort?.key);
    if (column?.sortBy && sort) {
      const by = column.sortBy;
      list = [...list].sort((a, b) => {
        const x = by(a);
        const y = by(b);
        const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return sort.down ? -order : order;
      });
    }
    return list;
  }, [rows, columns, query, sort, searchText]);

  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = shown.slice(current * pageSize, (current + 1) * pageSize);

  return (
    <div className="grid gap-3">
      {searchText && (
        <label className="grid max-w-sm gap-1 text-sm font-bold">
          Search
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
      )}
      {shown.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-canvas text-left text-label text-muted">
              <tr>
                {columns.map((column) => {
                  const active = sort?.key === column.key;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      aria-sort={active ? (sort!.down ? "descending" : "ascending") : undefined}
                      className={cn("px-3 py-3", column.align === "right" && "text-right")}
                    >
                      {column.sortBy ? (
                        <button
                          type="button"
                          className="font-bold underline-offset-2 hover:underline"
                          onClick={() => setSort({ key: column.key, down: active ? !sort!.down : false })}
                        >
                          {column.header}
                          {active && (sort!.down ? " ↓" : " ↑")}
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={rowKey(row)} aria-label={rowLabel?.(row)} className="border-t border-line align-top hover:bg-canvas/60">
                  {columns.map((column) => (
                    <td key={column.key} className={cn("px-3 py-3", column.align === "right" && "text-right")}>
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted">
            Page {current + 1} of {pages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

"use client";

/**
 * UI4: the one admin table. Sort by a column, search, pages, a sticky
 * header, and a row that opens its detail drawer (the first cell is the
 * button, so it works by keyboard). Wide tables scroll inside their frame.
 * UI4-12: under 640 px each row stacks into label / value lines (CSS only,
 * so screen readers still get a table).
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
  sortBy?: (row: Row) => string | number;
  align?: "left" | "right";
  /** Hidden below 768 px. */
  wide?: boolean;
};

type TableProps<Row> = {
  caption: string;
  rows: Row[];
  columns: Column<Row>[];
  rowKey: (row: Row) => string | number;
  rowLabel: (row: Row) => string;
  onOpen?: (row: Row) => void;
  /** Highlights the row whose drawer is open. */
  openKey?: string | number | null;
  searchText?: (row: Row) => string;
  pageSize?: number;
  empty: ReactNode;
  /** UI8-1: start with this search (e.g. from a link). */
  initialQuery?: string;
};

export function Table<Row>({
  caption,
  rows,
  columns,
  rowKey,
  rowLabel,
  onOpen,
  openKey,
  searchText,
  pageSize = 25,
  empty,
  initialQuery = "",
}: TableProps<Row>) {
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<{ key: string; down: boolean } | null>(null);
  const [page, setPage] = useState(0);

  const shown = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    let list = searchText && wanted ? rows.filter((row) => searchText(row).toLowerCase().includes(wanted)) : rows;
    const by = columns.find((column) => column.key === sort?.key)?.sortBy;
    if (by && sort) {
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
        <div className="max-w-xs">
          <label className="sr-only" htmlFor={`search-${caption}`}>
            Search {caption.toLowerCase()}
          </label>
          <Input
            id={`search-${caption}`}
            type="search"
            placeholder="Search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </div>
      )}
      {shown.length === 0 ? (
        typeof empty === "string" ? <EmptyState title={empty} /> : empty
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded-xl border border-ad-line bg-ad-surface">
          <table className="w-full border-collapse text-[15px] max-sm:block">
            <caption className="sr-only">{caption}</caption>
            <thead className="sticky top-0 z-10 bg-ad-raised text-left text-sm text-ad-muted max-sm:sr-only">
              <tr>
                {columns.map((column) => {
                  const active = sort?.key === column.key;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      aria-sort={active ? (sort!.down ? "descending" : "ascending") : undefined}
                      className={cn(
                        "border-b border-ad-line px-3 py-2 font-semibold",
                        column.align === "right" && "text-right",
                        column.wide && "hidden md:table-cell",
                      )}
                    >
                      {column.sortBy ? (
                        <button
                          type="button"
                          className="font-semibold hover:text-ad-ink"
                          onClick={() => setSort({ key: column.key, down: active ? !sort!.down : false })}
                        >
                          {column.header}
                          {active && <span aria-hidden="true">{sort!.down ? " ↓" : " ↑"}</span>}
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {visible.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    aria-label={rowLabel(row)}
                    // UI11-2: a click anywhere on the row opens it (the first
                    // cell stays a real button for keyboard and screen readers);
                    // links and buttons inside the row keep their own job.
                    onClick={
                      onOpen
                        ? (event) => {
                            const inner = (event.target as HTMLElement).closest("a, button, input, select, textarea, label");
                            if (!inner) onOpen(row);
                          }
                        : undefined
                    }
                    className={cn(
                      "border-b border-ad-line last:border-0 max-sm:grid max-sm:gap-1 max-sm:p-3",
                      onOpen && "cursor-pointer hover:bg-ad-raised",
                      openKey === key && "bg-ad-green-soft",
                    )}
                  >
                    {columns.map((column, index) => (
                      <td
                        key={column.key}
                        data-label={index === 0 ? undefined : column.header}
                        className={cn(
                          "px-3 py-2.5 align-top",
                          "max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:gap-2 max-sm:p-0 max-sm:text-left",
                          index > 0 && "max-sm:before:text-sm max-sm:before:text-ad-muted max-sm:before:content-[attr(data-label)]",
                          column.align === "right" && "ad-num text-right",
                          column.wide && "hidden md:table-cell",
                          index === 0 && "max-sm:block max-sm:text-base",
                        )}
                      >
                        {index === 0 && onOpen ? (
                          <button
                            type="button"
                            className="text-left font-semibold text-ad-ink underline-offset-2 hover:underline"
                            onClick={() => onOpen(row)}
                          >
                            {column.cell(row)}
                          </button>
                        ) : (
                          column.cell(row)
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button variant="secondary" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
            Previous
          </Button>
          <span className="ad-num text-ad-muted">
            Page {current + 1} of {pages}
          </span>
          <Button variant="secondary" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

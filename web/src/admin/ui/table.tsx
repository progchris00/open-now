"use client";

/**
 * UI4: the one admin table. Sort by a column, search, pages, a sticky
 * header, and a row that opens its detail drawer (the first cell is the
 * button, so it works by keyboard). Wide tables scroll inside their frame.
 * UI4-12: under 640 px each row stacks into label / value lines (CSS only,
 * so screen readers still get a table).
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { Button } from "./button";
import { Input } from "./field";
import { EmptyState } from "./states";
import { DensityToggle, useDensity } from "./density";
import { readPick, resolveSize, savePick, tableKey, useTablePrefs } from "./tablePrefs";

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
  /** UI37-4: a leading checkbox per row, for bulk actions. */
  pick?: { has: (key: string | number) => boolean; toggle: (key: string | number) => void };
  searchText?: (row: Row) => string;
  empty: ReactNode;
  /** UI8-1: start with this search (e.g. from a link). */
  initialQuery?: string;
  /** UI13-2: the key for this table's saved rows per page (default: from the caption). */
  prefKey?: string;
  /** UI12-2: pages come from the server (Orders); the footer asks for them. */
  server?: { page: number; pageSize: number; count: number; onPage: (page: number) => void; onPageSize: (size: number) => void; busy?: boolean };
  /** UI42-2: what makes a row "changed" (status, rider…): a live update highlights that row once. */
  rowVersion?: (row: Row) => string;
};

/** UI42-2: keys whose version changed (or that are new) since the last rows. */
export function changedKeys(before: Map<string | number, string>, after: Map<string | number, string>): Set<string | number> {
  const out = new Set<string | number>();
  for (const [key, version] of after) if (before.get(key) !== version) out.add(key);
  return out;
}

/**
 * UI42-2: the rows that just changed, for about 1.6 s; never on first load,
 * rows stay where they are. UI42-3: compared by content, not by array, so a
 * list rebuilt on every render (filtered riders, shops) never loops or flashes.
 */
function useFlash<Row>(rows: Row[], rowKey: (row: Row) => string | number, rowVersion?: (row: Row) => string) {
  const versions = new Map(rowVersion ? rows.map((row) => [rowKey(row), rowVersion(row)] as const) : []);
  const signature = Array.from(versions, ([key, version]) => `${key}\u0000${version}`).join("\n");
  const [seen, setSeen] = useState(() => ({ signature, versions }));
  const [flash, setFlash] = useState<Set<string | number>>(() => new Set());
  if (rowVersion && seen.signature !== signature) {
    const changed = changedKeys(seen.versions, versions);
    setSeen({ signature, versions });
    if (changed.size) setFlash(changed);
  }
  useEffect(() => {
    if (!flash.size) return;
    const timer = setTimeout(() => setFlash(new Set()), 1600);
    return () => clearTimeout(timer);
  }, [flash]);
  return flash;
}

/** First, last and around the current page, with "…" for gaps (1-based). */
export function pageNumbers(current: number, total: number): (number | "…")[] {
  const keep = [...new Set([1, total, current - 1, current, current + 1])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  keep.forEach((n, i) => {
    const gap = i > 0 ? n - keep[i - 1] : 1;
    if (gap === 2)
      out.push(n - 1); // one hidden page: show it, not "…"
    else if (gap > 2) out.push("…");
    out.push(n);
  });
  return out;
}

/** UI12-2: "Showing 11–20 of 312", rows per page, and numbered pages. */
function Pager({
  caption,
  page,
  pages,
  count,
  size,
  sizes,
  onPage,
  onSize,
}: {
  caption: string;
  page: number;
  pages: number;
  count: number;
  size: number;
  sizes: number[];
  onPage: (page: number) => void;
  onSize: (size: number) => void;
}) {
  const from = count === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(count, page * size);
  return (
    <div data-pager className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="ad-num text-ad-muted">
        Showing {from}–{to} of {count.toLocaleString("en-PH")}
      </span>
      <label className="flex items-center gap-2 text-ad-muted">
        Rows per page
        <select
          value={size}
          onChange={(e) => onSize(Number(e.target.value))}
          className="ad-select min-h-8 appearance-none rounded-md border border-ad-line bg-ad-surface py-1 pr-8 pl-2 text-ad-ink"
        >
          {(sizes.includes(size) ? sizes : [...sizes, size].sort((a, b) => a - b)).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <DensityToggle />
      {pages > 1 && (
        <nav aria-label={`${caption} pages`} className="flex items-center gap-1">
          {/* Icon-only: the name comes from aria-label, the tooltip from title. */}
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous page"
            title="Previous page"
            className="min-w-8 px-2"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <span className="hidden items-center gap-1 sm:flex">
            {pageNumbers(page, pages).map((n, i) =>
              n === "…" ? (
                <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-ad-muted">
                  …
                </span>
              ) : (
                <button
                  key={n}
                  type="button"
                  aria-label={`Page ${n}`}
                  aria-current={n === page ? "page" : undefined}
                  onClick={() => onPage(n)}
                  className={cn(
                    "ad-num min-h-8 min-w-8 rounded-md px-2",
                    n === page ? "bg-ad-green text-ad-on-fill font-semibold" : "text-ad-ink hover:bg-ad-raised",
                  )}
                >
                  {n}
                </button>
              ),
            )}
          </span>
          <span className="ad-num px-1 text-ad-muted sm:hidden">
            Page {page} of {pages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next page"
            title="Next page"
            className="min-w-8 px-2"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
        </nav>
      )}
    </div>
  );
}

export function Table<Row>({
  caption,
  rows,
  columns,
  rowKey,
  rowLabel,
  onOpen,
  openKey,
  pick,
  searchText,
  empty,
  initialQuery = "",
  server,
  prefKey,
  rowVersion,
}: TableProps<Row>) {
  const flash = useFlash(rows, rowKey, rowVersion);
  const density = useDensity();
  const cellY = density === "compact" ? "sm:py-1.5" : "sm:py-2.5";
  const prefs = useTablePrefs();
  const sizeName = prefKey ?? tableKey(caption);
  const [picked, setPicked] = useState(() => readPick(sizeName));
  const pageSize = server ? server.pageSize : resolveSize(sizeName, prefs, picked);
  const top = useRef<HTMLDivElement>(null);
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

  const count = server ? server.count : shown.length;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = server ? Math.min(server.page, pages) - 1 : Math.min(page, pages - 1);
  const visible = useMemo(() => (server ? shown : shown.slice(current * pageSize, (current + 1) * pageSize)), [server, shown, current, pageSize]);
  // UI13-1: the pager stays where it was on screen after a page or size change.
  const frame = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ top: number; rows: Row[] } | null>(null);
  const fullHeight = useRef<number | null>(null);
  const remember = () => {
    const pager = top.current?.querySelector("[data-pager]");
    const at = pager?.getBoundingClientRect().top;
    // Only when the pager is on screen (a click there), not from the address.
    anchor.current = at !== undefined && at >= 0 && at <= window.innerHeight ? { top: at, rows: visible } : null;
  };
  useLayoutEffect(() => {
    const box = frame.current;
    if (box) {
      // A short last page keeps the height of a full one, so nothing jumps.
      if (visible.length === pageSize) {
        box.style.minHeight = "";
        fullHeight.current = box.getBoundingClientRect().height;
      } else if (visible.length > 0 && fullHeight.current && current > 0) {
        box.style.minHeight = `${fullHeight.current}px`;
      } else {
        box.style.minHeight = "";
      }
    }
    const was = anchor.current;
    if (!was || was.rows === visible) return;
    anchor.current = null;
    const now = top.current?.querySelector("[data-pager]")?.getBoundingClientRect().top;
    if (now !== undefined && now !== was.top) window.scrollBy(0, now - was.top);
  }, [visible, pageSize, current]);
  const goTo = (next: number) => {
    remember();
    if (server) server.onPage(next);
    else setPage(next - 1);
  };
  const resize = (size: number) => {
    remember();
    fullHeight.current = null;
    if (server) return server.onPageSize(size);
    setPicked(size);
    setPage(0);
    savePick(sizeName, size);
  };

  return (
    <div ref={top} className="grid min-w-0 scroll-mt-20 grid-cols-1 gap-3">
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
        typeof empty === "string" ? (
          <EmptyState title={empty} />
        ) : (
          empty
        )
      ) : (
        // UI12-2: no inner vertical scroll; the page scrolls and the header stays put.
        <div
          ref={frame}
          data-table-frame
          data-density={density}
          aria-busy={server?.busy || undefined}
          className={cn("relative rounded-xl border border-ad-line bg-ad-surface max-2xl:overflow-x-auto", server?.busy && "opacity-80")}
        >
          {/* UI47-2: a shimmer bar along the top while the table refreshes. */}
          {server?.busy && <span data-table-progress aria-hidden="true" className="ad-shimmer absolute inset-x-0 top-0 z-20 h-0.5 rounded-t-xl" />}
          <table className="w-full border-collapse text-[15px] max-sm:block">
            <caption className="sr-only">{caption}</caption>
            <thead className="z-10 bg-ad-raised 2xl:sticky 2xl:top-14 text-left text-sm text-ad-muted max-sm:sr-only">
              <tr>
                {pick && (
                  <th scope="col" className="w-10 px-3 py-2.5">
                    <span className="sr-only">Pick</span>
                  </th>
                )}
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
                    data-updated={flash.has(key) || undefined}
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
                      "border-b border-ad-line transition-colors duration-700 last:border-0 max-sm:grid max-sm:gap-1 max-sm:p-3",
                      onOpen && "cursor-pointer hover:bg-ad-raised",
                      flash.has(key) && "bg-ad-amber-soft",
                      openKey === key && "bg-ad-green-soft",
                    )}
                  >
                    {pick && (
                      <td className={cn("w-10 px-3 align-middle max-sm:block max-sm:p-0", cellY)}>
                        <input
                          type="checkbox"
                          aria-label={`Pick ${rowLabel(row)}`}
                          checked={pick.has(key)}
                          onChange={() => pick.toggle(key)}
                          className="size-4 accent-ad-green"
                        />
                      </td>
                    )}
                    {columns.map((column, index) => (
                      <td
                        key={column.key}
                        data-label={index === 0 ? undefined : column.header}
                        className={cn(
                          "px-3 align-middle",
                          cellY,
                          "max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:items-center max-sm:gap-2 max-sm:p-0 max-sm:text-left",
                          index > 0 && "max-sm:before:text-sm max-sm:before:text-ad-muted max-sm:before:content-[attr(data-label)]",
                          column.align === "right" && "ad-num text-right",
                          column.wide && "hidden md:table-cell",
                          index === 0 && "max-sm:block max-sm:text-base",
                        )}
                      >
                        {index === 0 && onOpen ? (
                          <button type="button" className="text-left font-semibold text-ad-ink underline-offset-2 hover:underline" onClick={() => onOpen(row)}>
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
      {count > 0 && (
        <Pager caption={caption} page={current + 1} pages={pages} count={count} size={pageSize} sizes={prefs.sizes} onPage={goTo} onSize={resize} />
      )}
    </div>
  );
}

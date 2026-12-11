"use client";

/**
 * UI8-1 Search (Ctrl K / ⌘K, or /): one box for orders, shops, riders,
 * customers, areas, pages and settings. Empty: a hint and recent searches,
 * no results. From 2 characters (debounced): results grouped in a fixed
 * order, 5 per group. Pages and settings are matched here; the rest by the
 * server. Each admin chooses what it covers in Settings → Search.
 */
import { Loader2, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { ALL_SEARCH_TYPES, useAdminSearch, useSearchPreference, useSettings } from "@/api/admin";
import { knownSettings } from "@/features/admin/settings/catalog";
import { cn } from "@/lib/cn";

import { useFocusTrap } from "../ui/focus";
import { PAGES } from "./routes";

export type Result = { label: string; href: string; hint: string; group: string };

const GROUPS: { type: string; title: string }[] = [
  { type: "order", title: "Orders" },
  { type: "shop", title: "Shops" },
  { type: "rider", title: "Riders" },
  { type: "customer", title: "Customers" },
  { type: "area", title: "Areas" },
  { type: "page", title: "Pages" },
  { type: "setting", title: "Settings" },
];
const PER_GROUP = 5;
export const RECENT_KEY = "openow.admin.recent-searches";

/** Pages and settings that match, worked out here (no server call). */
export function results(query: string): Result[] {
  const wanted = query.trim().toLowerCase();
  if (wanted.length < 2) return [];
  const pages = PAGES.filter((page) => page.label.toLowerCase().includes(wanted) || page.group.toLowerCase().includes(wanted)).map(
    (page) => ({ label: page.label, href: page.href, hint: page.group, group: "page" }),
  );
  const settings = knownSettings()
    .filter((setting) => setting.label.toLowerCase().includes(wanted))
    .map((setting) => ({ label: setting.label, href: `/admin/settings?section=${setting.group}#${setting.key}`, hint: "Setting", group: "setting" }));
  return [...pages, ...settings];
}

function readRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((r): r is string => typeof r === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

function remember(query: string) {
  try {
    const next = [query, ...readRecent().filter((r) => r !== query)].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Private mode: nothing remembered.
  }
}

function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  // UI14-4: settings are found by the server's labels (and new ones show up).
  useSettings();
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>(readRecent);
  useFocusTrap(ref, true, onClose);
  const pref = useSearchPreference();
  const types: string[] = useMemo(() => pref.data?.types ?? [...ALL_SEARCH_TYPES], [pref.data]);
  const settled = useDebounced(query.trim(), 250);
  const search = useAdminSearch(settled, types);
  const typing = query.trim().length >= 2;

  const groups = useMemo(() => {
    if (!typing) return [];
    const local = results(query);
    const server = search.data?.groups ?? [];
    return GROUPS.filter((g) => types.includes(g.type))
      .map((g) => {
        const fromServer = server.find((s) => s.type === g.type);
        const items: Result[] = fromServer
          ? fromServer.items.map((item) => ({ label: item.label, hint: item.detail, href: item.href, group: g.type }))
          : local.filter((r) => r.group === g.type).slice(0, PER_GROUP);
        const total = fromServer ? fromServer.total : local.filter((r) => r.group === g.type).length;
        return { ...g, items, total };
      })
      .filter((g) => g.items.length > 0);
  }, [typing, query, search.data, types]);

  const flat = groups.flatMap((g) => g.items);
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.items.length, 0));
  const current = Math.min(active, Math.max(flat.length - 1, 0));
  const go = (result: Result | undefined) => {
    if (!result) return;
    remember(query.trim());
    onClose();
    router.push(result.href);
  };

  return (
    <div className="fixed inset-0 z-[65] grid items-start justify-items-center p-0 sm:p-4 sm:pt-[10vh]">
      <div aria-hidden="true" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Quick search"
        className="relative grid h-full w-full max-w-2xl grid-rows-[auto_1fr] overflow-hidden bg-ad-surface text-ad-ink shadow-2xl sm:h-auto sm:rounded-2xl"
      >
        {/* UI12-0: the search row underlines in green while typing, instead of a blue box. */}
        <div className="flex items-center gap-2 border-b-2 border-ad-line px-4 focus-within:border-ad-green">
          <Search aria-hidden="true" className="size-5 text-ad-muted" />
          <input
            data-plain-focus=""
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={flat.length ? `${id}-${current}` : undefined}
            aria-label="Search Openow"
            placeholder="Search orders, shops, riders, customers…"
            className="min-h-14 flex-1 bg-transparent text-base outline-none placeholder:text-ad-muted"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive((current + step + flat.length) % Math.max(flat.length, 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                go(flat[current]);
              }
            }}
          />
          {typing && search.isFetching && <Loader2 aria-label="Searching" className="size-4 animate-spin text-ad-muted" />}
        </div>
        <div id={`${id}-list`} data-plain-focus="" role="listbox" aria-label="Results" className="max-h-[70vh] overflow-y-auto p-2">
          {!typing && (
            <div className="grid gap-3 px-3 py-3">
              <p className="text-sm text-ad-muted">Search orders, shops, riders, customers, areas and pages. Type at least 2 characters.</p>
              {recent.length > 0 && (
                <div className="grid gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ad-muted">Recent</span>
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem(RECENT_KEY);
                        setRecent([]);
                      }}
                      className="text-xs text-ad-muted hover:text-ad-ink"
                    >
                      Clear recent searches
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recent.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setQuery(r)}
                        className="rounded-full border border-ad-line px-3 py-1 text-sm hover:bg-ad-raised"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {typing && search.isError && (
            <p className="px-3 py-2 text-sm text-ad-amber-ink">Search is unavailable. Pages still work.</p>
          )}
          {typing && groups.length === 0 && !search.isFetching && settled === query.trim() && (
            <p className="px-3 py-2 text-ad-muted">No matches for “{query.trim()}”.</p>
          )}
          {groups.map((g, gi) => (
            <div key={g.type} role="group" aria-label={g.title} className="grid gap-0.5 pb-2">
              <div className="flex items-baseline justify-between px-3 pt-1 pb-0.5">
                <span className="text-xs font-semibold text-ad-muted">{g.title}</span>
                {g.total > g.items.length && <span className="text-xs text-ad-muted">{g.total} found</span>}
              </div>
              {g.items.map((result, ii) => {
                const at = starts[gi] + ii;
                return (
                  <div
                    key={`${result.group}-${result.href}-${result.label}`}
                    id={`${id}-${at}`}
                    role="option"
                    aria-selected={at === current}
                    onMouseEnter={() => setActive(at)}
                    onClick={() => go(result)}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2",
                      at === current && "bg-ad-green-soft",
                    )}
                  >
                    <span className="truncate font-semibold">{result.label}</span>
                    <span className="shrink-0 truncate text-sm text-ad-muted">{result.hint}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <button type="button" aria-label="Close search" onClick={onClose} className="absolute top-3 right-3 rounded-md p-1 text-ad-muted sm:hidden">
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  );
}

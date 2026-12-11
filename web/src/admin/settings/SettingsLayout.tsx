"use client";

/**
 * UI14-3: the Settings layout. A search across everything at the top; the
 * sections on the left in two groups ("Your console" only you see; "Platform
 * rules" apply to everyone, with a count each); on phones a section picker
 * replaces the nav. Each section says who it affects.
 */
import type { LucideIcon } from "lucide-react";
import { Archive, Bike, KeyRound, ReceiptText, Search as SearchIcon, ShoppingBag, Store, UsersRound, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";

import type { Setting } from "@/api/admin";
import { cn } from "@/lib/cn";

import { Badge } from "../ui/badge";
import { PERSONAL_SECTIONS, sectionHref } from "./sections";

export type PlatformGroup = { id: string; label: string; summary: string; icon: string };

const ICONS: Record<string, LucideIcon> = {
  "shopping-bag": ShoppingBag,
  bike: Bike,
  receipt: ReceiptText,
  users: UsersRound,
  store: Store,
  key: KeyRound,
  archive: Archive,
  wrench: Wrench,
};

type Hit = { id: string; label: string; where: string; href: string; scope: "you" | "everyone" };

const words = (text: string) => text.toLowerCase();

/** Everything the search can find: your console sections (by keywords too), platform groups and settings. */
export function searchSettings(query: string, settings: Setting[], groups: PlatformGroup[], labelOf: (s: Setting) => { label: string; group: string }): Hit[] {
  const wanted = words(query.trim());
  if (!wanted) return [];
  const terms = wanted.split(/\s+/);
  const matches = (text: string) => terms.every((t) => words(text).includes(t));
  const hits: Hit[] = [];
  for (const s of PERSONAL_SECTIONS) {
    // A matching tab jumps straight to it ("rows per page" → Orders › Tables).
    const tabHits = (s.tabs ?? []).filter((t) => matches(`${t.label} ${(t.keywords ?? []).join(" ")}`));
    for (const t of tabHits) {
      hits.push({ id: `you-${s.id}-${t.id}`, label: `${s.label} › ${t.label}`, where: "Your console", href: sectionHref(s.id, t.id), scope: "you" });
    }
    if (!tabHits.length && matches(`${s.label} ${s.summary} ${s.keywords.join(" ")}`)) {
      hits.push({ id: `you-${s.id}`, label: s.label, where: "Your console", href: sectionHref(s.id), scope: "you" });
    }
  }
  for (const g of groups) {
    if (matches(`${g.label} ${g.summary}`)) hits.push({ id: `group-${g.id}`, label: g.label, where: "Platform rules", href: sectionHref(g.id), scope: "everyone" });
  }
  for (const s of settings) {
    const { label, group } = labelOf(s);
    const groupLabel = groups.find((g) => g.id === group)?.label ?? "Other";
    if (matches(`${label} ${s.description} ${s.key.replaceAll("_", " ")} ${groupLabel}`)) {
      hits.push({ id: `set-${s.key}`, label, where: groupLabel, href: `${sectionHref(group)}#${s.key}`, scope: "everyone" });
    }
  }
  return hits.slice(0, 30);
}

export function SettingsSearch({ settings, groups, labelOf }: { settings: Setting[]; groups: PlatformGroup[]; labelOf: (s: Setting) => { label: string; group: string } }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const listId = useId();
  const box = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchSettings(query, settings, groups, labelOf), [query, settings, groups, labelOf]);
  const open = query.trim().length > 0;
  const go = (hit: Hit) => {
    router.push(hit.href);
    setQuery("");
  };
  return (
    <div className="relative">
      <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ad-muted" />
      <input
        ref={box}
        type="search"
        role="combobox"
        aria-label="Search all settings"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && hits[at] ? `${listId}-${hits[at].id}` : undefined}
        placeholder="Search all settings: rows per page, delivery fee, columns…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAt((i) => Math.min(i + 1, hits.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAt((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && hits[at]) {
            e.preventDefault();
            go(hits[at]);
          } else if (e.key === "Escape") {
            setQuery("");
          }
        }}
        className="min-h-12 w-full rounded-xl border border-ad-line bg-ad-surface pr-4 pl-11 text-base shadow-sm"
      />
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-xl border border-ad-line bg-ad-surface p-1.5 shadow-lg">
          {hits.length === 0 ? (
            <p className="px-3 py-2 text-sm text-ad-muted">
              Nothing matches “{query.trim()}”.{" "}
              <button type="button" className="font-semibold text-ad-green hover:underline" onClick={() => setQuery("")}>
                Clear search
              </button>
            </p>
          ) : (
            <ul role="listbox" id={listId} aria-label="Settings found" className="grid gap-0.5">
              {hits.map((hit, i) => (
                <li
                  key={hit.id}
                  id={`${listId}-${hit.id}`}
                  role="option"
                  aria-selected={i === at}
                  onMouseEnter={() => setAt(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(hit)}
                  className={cn("grid cursor-pointer rounded-lg px-3 py-2", i === at && "bg-ad-raised")}
                >
                  <span className="font-medium">{hit.label}</span>
                  <span className="text-xs text-ad-muted">
                    {hit.where} · {hit.scope === "you" ? "Only you" : "Applies to everyone"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

type NavProps = { active: string; tab: string | null; groups: PlatformGroup[]; counts: Record<string, number> };

/**
 * Only groups that hold settings are listed (Other appears only when needed).
 * While settings load (no counts yet) every group but Other shows; the open
 * one always does.
 */
export const shownGroups = (groups: PlatformGroup[], counts: Record<string, number>, active?: string) => {
  const loading = Object.keys(counts).length === 0;
  return groups.filter((g) => g.id === active || (loading ? g.id !== "other" : (counts[g.id] ?? 0) > 0));
};

export function SettingsNav({ active, tab, groups, counts }: NavProps) {
  const item = (current: boolean) =>
    cn("flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 font-medium hover:bg-ad-raised", current && "bg-ad-green-soft font-semibold text-ad-green");
  return (
    <nav aria-label="Settings sections" className="sticky top-20 grid content-start gap-5 max-lg:hidden">
      <div role="group" aria-labelledby="nav-yours" className="grid gap-0.5">
        <p id="nav-yours" className="px-2.5 pb-1 text-xs font-semibold tracking-wide text-ad-muted uppercase">
          Your console
        </p>
        {PERSONAL_SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.id} className="grid gap-0.5">
              <Link href={sectionHref(s.id)} aria-current={s.id === active ? "page" : undefined} className={item(s.id === active)}>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {s.label}
              </Link>
              {s.tabs && s.id === active && (
                <div className="ml-8 grid gap-0.5 border-l border-ad-line pl-2" aria-hidden="true">
                  {s.tabs.map((t) => (
                    <Link
                      key={t.id}
                      tabIndex={-1}
                      href={sectionHref(s.id, t.id)}
                      className={cn("rounded-md px-2 py-1 text-sm hover:bg-ad-raised", t.id === tab ? "font-semibold text-ad-green" : "text-ad-muted")}
                    >
                      {t.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div role="group" aria-labelledby="nav-rules" className="grid gap-0.5">
        <p id="nav-rules" className="px-2.5 pb-1 text-xs font-semibold tracking-wide text-ad-muted uppercase">
          Platform rules
        </p>
        {shownGroups(groups, counts, active).map((g) => {
          const Icon = ICONS[g.icon] ?? Wrench;
          const n = counts[g.id] ?? 0;
          return (
            <Link
              key={g.id}
              href={sectionHref(g.id)}
              aria-current={g.id === active ? "page" : undefined}
              className={item(g.id === active)}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {/* The name is the visible text plus words only screen readers hear. */}
              <span className="min-w-0 flex-1 truncate" title={g.label}>
                {g.label}
                <span className="sr-only">, </span>
              </span>
              <span className="ad-num text-xs text-ad-muted">
                {n}
                <span className="sr-only">{n === 1 ? " setting" : " settings"}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Phones and tablets: one picker under the search instead of the nav. */
export function SectionPicker({ active, groups, counts }: Omit<NavProps, "tab">) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="grid gap-1 lg:hidden">
      <span className="text-sm font-semibold">Section</span>
      <select
        value={active}
        onChange={(e) => router.replace(`${pathname}?section=${e.target.value}`, { scroll: false })}
        className="ad-select min-h-11 appearance-none rounded-lg border border-ad-line bg-ad-surface pr-10 pl-3"
      >
        <optgroup label="Your console">
          {PERSONAL_SECTIONS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Platform rules">
          {shownGroups(groups, counts, active).map((g) => (
            <option key={g.id} value={g.id}>
              {g.label} ({counts[g.id] ?? 0})
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}

export function ScopeLine({ scope, where }: { scope: "you" | "everyone"; where: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-ad-muted">
      <span>{where}</span>
      <span aria-hidden="true">·</span>
      {scope === "you" ? <Badge>Only you</Badge> : <Badge tone="amber">Applies to everyone</Badge>}
      <span>{scope === "you" ? "Only you see this choice." : "A change applies to every customer, shop and rider."}</span>
    </p>
  );
}

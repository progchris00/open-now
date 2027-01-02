"use client";

/**
 * UI43 "Ink sidebar and board": the five hubs (Now, People, Money, Trust,
 * Setup) and their pages in the ink sidebar, each page with what waits on it.
 * Phones get the hubs at the bottom and the hub's pages as tabs at the top.
 * Zero shows nothing; above zero is a sodium count.
 */
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useMemo, useSyncExternalStore, ViewTransition } from "react";
import { usePathname } from "next/navigation";

import type { AdminCounts } from "@/api/admin";
import { cn } from "@/lib/cn";

import { familyOf, HUBS, hubOf, hubPages, isLit, PAGES, waitingByHub, waitingByPage } from "./routes";

/** The count after a label: "3" on screen, "3 waiting" to a screen reader. */
function Count({ n, className }: { n: number | undefined; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "ad-num inline-grid min-w-5 place-content-center rounded-full bg-ad-amber px-1.5 text-xs leading-5 font-extrabold text-on-sodium",
        className,
      )}
    >
      {n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

/**
 * UI43 (revised): the ink sidebar. All five hubs always open as labelled
 * sections; every page carries its own waiting count; the current page is a
 * lit row with an amber edge. 72 px icons at 768–1023 px, 256 px from 1024 px.
 */
const CLOSED_KEY = "ad-sidebar-closed";

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
function snapshot(): string {
  try {
    return localStorage.getItem(CLOSED_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parseClosed(text: string): string[] {
  try {
    const raw: unknown = JSON.parse(text);
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function Sidebar({ counts }: { counts: AdminCounts | undefined }) {
  const pathname = usePathname();
  const waiting = waitingByPage(counts);
  const totals = waitingByHub(counts);
  const current = hubOf(pathname)?.label;
  // UI43-5: each section drops down again; what you closed stays closed.
  const stored = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const closed = useMemo(() => parseClosed(stored), [stored]);
  const toggle = (hub: string) => {
    const next = closed.includes(hub) ? closed.filter((h) => h !== hub) : [...closed, hub];
    try {
      localStorage.setItem(CLOSED_KEY, JSON.stringify(next));
    } catch {
      // Private mode: nothing is kept.
    }
    listeners.forEach((listener) => listener());
  };
  return (
    <nav aria-label="Admin pages" className="grid content-start gap-2 px-3 pb-4">
      {HUBS.map((hub) => {
        const open = hub.label === current || !closed.includes(hub.label);
        const listId = `hub-pages-${hub.label}`;
        const total = totals[hub.label] ?? 0;
        return (
          <div key={hub.label} role="group" aria-labelledby={`hub-${hub.label}`} className="grid gap-0.5">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => toggle(hub.label)}
              className="flex min-h-8 items-center gap-2 rounded-lg px-3 text-xs font-bold text-ad-bar-muted hover:text-ad-bar-ink max-lg:hidden"
            >
              <span id={`hub-${hub.label}`} className="flex-1 text-left">
                {hub.label}
              </span>
              {!open && total ? " " : null}
              {!open && <Count n={total} />}
              <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform motion-reduce:transition-none", !open && "-rotate-90")} />
            </button>
            {/* UI47-3: the section slides (grid rows 1fr → 0fr); closed links turn invisible, so they leave the tab order. */}
            <div
              id={listId}
              data-closed={open ? undefined : ""}
              className={cn(
                "grid transition-[grid-template-rows,visibility] duration-200 ease-out motion-reduce:transition-none",
                open ? "grid-rows-[1fr]" : "lg:grid-rows-[0fr] lg:invisible",
              )}
            >
              <div className="grid min-h-0 gap-0.5 overflow-hidden">
                {hubPages(hub.label).map((page) => {
                  const on = isLit(page, pathname);
                  const n = waiting[page.href];
                  const Icon = page.icon;
                  return (
                    <Link
                      key={page.href}
                      href={page.href}
                      aria-current={on ? "page" : undefined}
                      title={page.label}
                      className={cn(
                        "relative isolate flex min-h-9 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-ad-bar-muted transition-colors duration-150 hover:bg-ad-raised hover:text-ad-bar-ink max-lg:justify-center max-lg:px-0",
                        on && "text-ad-bar-ink hover:bg-transparent",
                      )}
                    >
                      {/* UI84-7: a filled pill that slides to the new page (no side bar). */}
                      {on && (
                        <ViewTransition name="admin-nav-pill" share="tab-pill">
                          <span data-nav-pill="" aria-hidden="true" className="absolute inset-0 -z-10 rounded-lg bg-ad-green-soft ring-1 ring-white/10" />
                        </ViewTransition>
                      )}
                      <Icon aria-hidden="true" className={cn("size-[18px] shrink-0", on && "text-[#8ee0b6]")} />
                      <span className="min-w-0 flex-1 truncate max-lg:sr-only">{page.label}</span>
                      {n ? " " : null}
                      <Count n={n} className="max-lg:absolute max-lg:top-0.5 max-lg:right-1 max-lg:min-w-4 max-lg:px-1 max-lg:text-[10px] max-lg:leading-4" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

/** Phones: the current hub's pages as tabs under the top bar (the sidebar lists them on larger screens). */
export function PageTabs({ counts }: { counts: AdminCounts | undefined }) {
  const pathname = usePathname();
  const hub = hubOf(pathname);
  const waiting = waitingByPage(counts);
  return (
    <div className="sticky top-14 z-30 flex min-w-0 items-center gap-4 border-b border-ad-line bg-ad-bg/95 px-4 backdrop-blur md:hidden">
      {hub ? (
        <nav aria-label={`Pages in ${hub.label}`} className="-mb-px grid min-w-0 flex-1 auto-cols-fr grid-flow-col">
          {hubPages(hub.label).map((page) => {
            const on = isLit(page, pathname);
            const n = waiting[page.href];
            return (
              <Link
                key={page.href}
                href={page.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex min-h-12 min-w-0 items-center justify-center gap-1.5 border-b-[3px] px-1 py-1 text-center text-sm leading-tight font-semibold",
                  on ? "border-ad-green font-bold text-ad-ink" : "border-transparent text-ad-muted hover:text-ad-ink",
                )}
              >
                {page.label}
                {n ? " " : null}
                <Count n={n} />
              </Link>
            );
          })}
        </nav>
      ) : (
        <span className="h-12 flex-1" />
      )}
    </div>
  );
}

/** Phones: the five hubs at the bottom, with the same counts. */
export function PhoneHubs({ counts }: { counts: AdminCounts | undefined }) {
  const pathname = usePathname();
  const here = hubOf(pathname)?.label;
  const waiting = waitingByHub(counts);
  return (
    <nav
      aria-label="Hubs (phone)"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ad-line bg-ad-surface px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
    >
      {HUBS.map(({ label, href, icon: Icon }) => {
        const on = label === here;
        return (
          <Link
            key={label}
            href={href}
            aria-current={on ? "true" : undefined}
            className={cn("grid min-h-14 justify-items-center gap-0.5 text-xs font-semibold", on ? "text-ad-green" : "text-ad-muted")}
          >
            <span className={cn("relative grid h-8 w-12 place-items-center rounded-full", on && "bg-ad-green-soft")}>
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <span className="flex items-center gap-1">
              {label}
              {waiting[label] ? " " : null}
              <Count n={waiting[label]} className="min-w-4 px-1 text-[11px] leading-4" />
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** UI43-7: Security and Settings hold their related pages as tabs. */
export function FamilyTabs() {
  const pathname = usePathname();
  const family = familyOf(pathname);
  if (!family) return null;
  const links = [
    { href: family.href, label: family.first },
    ...family.members.map((href) => ({ href, label: PAGES.find((p) => p.href === href)?.label ?? href })),
  ];
  return (
    <nav aria-label={family.label} className="mb-5 flex flex-wrap gap-x-1 border-b border-ad-line">
      {links.map((link) => {
        const on = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "-mb-px flex min-h-11 shrink-0 items-center border-b-[3px] px-3 font-semibold whitespace-nowrap",
              on ? "border-ad-green text-ad-ink" : "border-transparent text-ad-muted hover:text-ad-ink",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

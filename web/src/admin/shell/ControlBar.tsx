"use client";

/**
 * UI43 "Ink sidebar and board": the five hubs (Now, People, Money, Trust,
 * Setup) and their pages in the ink sidebar, each page with what waits on it.
 * Phones get the hubs at the bottom and the hub's pages as tabs at the top.
 * Zero shows nothing; above zero is a sodium count.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { AdminCounts } from "@/api/admin";
import { cn } from "@/lib/cn";

import { HUBS, hubOf, hubPages, isCurrentPage, waitingByHub, waitingByPage } from "./routes";

/** The count after a label: "3" on screen, "3 waiting" to a screen reader. */
function Count({ n, className }: { n: number | undefined; className?: string }) {
  if (!n) return null;
  return (
    <span className={cn("ad-num inline-grid min-w-5 place-content-center rounded-full bg-ad-amber px-1.5 text-xs leading-5 font-extrabold text-on-sodium", className)}>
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
export function Sidebar({ counts }: { counts: AdminCounts | undefined }) {
  const pathname = usePathname();
  const waiting = waitingByPage(counts);
  return (
    <nav aria-label="Admin pages" className="grid content-start gap-5 px-3 pb-6">
      {HUBS.map((hub) => (
        <div key={hub.label} role="group" aria-labelledby={`hub-${hub.label}`} className="grid gap-0.5">
          <p id={`hub-${hub.label}`} className="px-3 pb-1 text-xs font-bold text-ad-bar-muted max-lg:sr-only">
            {hub.label}
          </p>
          {hubPages(hub.label).map((page) => {
            const on = isCurrentPage(page, pathname);
            const n = waiting[page.href];
            const Icon = page.icon;
            return (
              <Link
                key={page.href}
                href={page.href}
                aria-current={on ? "page" : undefined}
                title={page.label}
                className={cn(
                  "relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-ad-bar-muted hover:bg-ad-raised hover:text-ad-bar-ink max-lg:justify-center max-lg:px-0",
                  on && "bg-ad-green-soft text-ad-bar-ink before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-ad-amber",
                )}
              >
                <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                <span className="min-w-0 flex-1 truncate max-lg:sr-only">{page.label}</span>
                {n ? " " : null}
                <Count n={n} className="max-lg:absolute max-lg:top-0.5 max-lg:right-1 max-lg:min-w-4 max-lg:px-1 max-lg:text-[10px] max-lg:leading-4" />
              </Link>
            );
          })}
        </div>
      ))}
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
        <nav aria-label={`Pages in ${hub.label}`} className="-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
          {hubPages(hub.label).map((page) => {
            const on = isCurrentPage(page, pathname);
            const n = waiting[page.href];
            return (
              <Link
                key={page.href}
                href={page.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-12 shrink-0 items-center gap-2 border-b-[3px] px-2.5 text-[15px] font-semibold whitespace-nowrap",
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

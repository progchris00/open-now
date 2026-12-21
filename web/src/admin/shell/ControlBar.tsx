"use client";

/**
 * UI43-1 "Control bar and board": the five hubs (Now, People, Money, Trust,
 * Setup) live in the ink control bar, each carrying what waits in it; the
 * hub's pages are tabs under the bar, each with its own count. Phones get the
 * hubs at the bottom. Zero shows nothing; above zero is a sodium count.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { AdminCounts } from "@/api/admin";
import { PhClock } from "@/components/clock/PhClock";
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

/** The hubs, inside the control bar (768 px and up). */
export function HubLinks({ counts }: { counts: AdminCounts | undefined }) {
  const pathname = usePathname();
  const here = hubOf(pathname)?.label;
  const waiting = waitingByHub(counts);
  return (
    <nav aria-label="Hubs" className="flex min-w-0 items-center gap-1 max-md:hidden">
      {HUBS.map((hub) => {
        const on = hub.label === here;
        return (
          <Link
            key={hub.label}
            href={hub.href}
            aria-current={on ? "true" : undefined}
            className={cn(
              "relative flex h-14 items-center gap-2 px-3 text-[15px] font-bold text-ad-bar-muted hover:text-ad-bar-ink",
              "after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full",
              on && "text-ad-bar-ink after:bg-ad-amber",
            )}
          >
            {hub.label}
            {waiting[hub.label] ? " " : null}
            <Count n={waiting[hub.label]} />
          </Link>
        );
      })}
    </nav>
  );
}

/** The current hub's pages, as tabs under the bar, with the PH clock (or a counts note) on the right. */
export function PageTabs({ counts, failed }: { counts: AdminCounts | undefined; failed: boolean }) {
  const pathname = usePathname();
  const hub = hubOf(pathname);
  const waiting = waitingByPage(counts);
  return (
    <div className="sticky top-14 z-30 flex min-w-0 items-center gap-4 border-b border-ad-line bg-ad-bg/95 px-4 backdrop-blur md:px-6 xl:px-8">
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
      {failed && !counts ? (
        <p role="status" className="shrink-0 text-sm text-ad-muted max-sm:sr-only">
          Counts unavailable. The pages still work.
        </p>
      ) : (
        <span title="PH time" className="shrink-0 text-sm text-ad-muted max-lg:hidden">
          <PhClock />
        </span>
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

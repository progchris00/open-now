"use client";

/**
 * UI4-2 The work rail: what needs a person, most urgent first, as amber bars
 * that grow with the count; then every page by job. At 768–1023 px it is a
 * thin rail of icons with the waiting total.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import { type AdminCounts } from "@/api/admin";
import { cn } from "@/lib/cn";

import { isCurrentPage, PAGES, waitingLines } from "./routes";

/* Tailwind needs whole class names: one per tenth of the bar. */
const BAR_WIDTHS = ["w-[8%]", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-1/2", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];

type RailProps = {
  counts: AdminCounts | undefined;
  failed: boolean;
  compact?: boolean;
  onNavigate?: () => void;
};

export function Waiting({ counts, failed, compact, onNavigate }: RailProps) {
  if (failed && !counts) {
    return <p className={cn("text-sm text-ad-muted", compact && "sr-only")}>Counts unavailable. The pages still work.</p>;
  }
  if (!counts) return <p className="sr-only">Loading waiting work</p>;
  const lines = waitingLines(counts);
  const total = lines.reduce((sum, line) => sum + line.count, 0);
  if (compact) {
    return total > 0 ? (
      <Link
        href={lines[0].href}
        onClick={onNavigate}
        aria-label={`${total} waiting. Open ${lines[0].label.toLowerCase()}`}
        className="ad-num grid size-11 place-content-center rounded-lg bg-ad-amber-soft font-bold text-ad-amber-ink"
      >
        {total}
      </Link>
    ) : null;
  }
  if (lines.length === 0) return <p className="text-sm text-ad-muted">Nothing is waiting.</p>;
  return (
    <ul className="grid gap-1">
      {lines.map((line) => (
        <li key={line.key}>
          <Link
            href={line.href}
            onClick={onNavigate}
            className="group grid gap-1 rounded-lg px-2 py-1.5 hover:bg-ad-raised"
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold">{line.label}</span>
              <span className="ad-num font-bold text-ad-amber-ink">{line.count}</span>
            </span>
            <span aria-hidden="true" className="h-1.5 rounded-full bg-ad-line">
              <span
                data-share={line.share}
                className={cn("block h-full rounded-full bg-ad-amber motion-safe:transition-[width]", BAR_WIDTHS[Math.round(line.share * 10)])}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PageLinks({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin pages" className="grid gap-4">
      {[...new Set(PAGES.map((page) => page.group))].map((group) => (
        <div key={group} className="grid gap-0.5">
          <p className={cn("px-2 pb-1 text-[13px] text-ad-muted", compact && "sr-only")}>{group}</p>
          {PAGES.filter((page) => page.group === group).map((page) => {
            const current = isCurrentPage(page, pathname);
            const Icon = page.icon;
            return (
              <Link
                key={page.href}
                href={page.href}
                onClick={onNavigate}
                aria-current={current ? "page" : undefined}
                aria-label={compact ? page.label : undefined}
                title={compact ? page.label : undefined}
                className={cn(
                  "flex min-h-10 items-center gap-2.5 rounded-lg px-2 font-medium text-ad-ink hover:bg-ad-raised",
                  current && "bg-ad-green-soft font-semibold text-ad-green",
                  compact && "justify-center",
                )}
              >
                <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                {!compact && page.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function WorkRail({ counts, failed, compact, onNavigate }: RailProps) {
  return (
    <div className="grid content-start gap-6">
      <section aria-label="Waiting" className="grid gap-2">
        <h2 className={cn("px-2 font-bold", compact && "sr-only")}>Waiting</h2>
        <Waiting counts={counts} failed={failed} compact={compact} onNavigate={onNavigate} />
      </section>
      <PageLinks compact={compact} onNavigate={onNavigate} />
    </div>
  );
}

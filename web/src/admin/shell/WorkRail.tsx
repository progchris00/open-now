"use client";

/**
 * UI4-2 The work rail: every page by job. At 768–1023 px it is a thin rail
 * of icons. UI42-1: what needs a person moved out of the rail into the
 * waiting strip above every page (WaitingStrip); the Waiting list stays for
 * the phone's Waiting sheet.
 */
import Link from "next/link";
import { CircleCheck, ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { type AdminCounts } from "@/api/admin";
import { cn } from "@/lib/cn";

import { isCurrentPage, railGroups, waitingByGroup, waitingLines } from "./routes";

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

const RAIL_KEY = "openow.admin.rail";

function savedClosed(): string[] {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(RAIL_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** UI7-1: every group can be closed; the choice is kept; the current page's group stays open. */
export function PageLinks({
  compact,
  onNavigate,
  counts,
}: {
  compact?: boolean;
  onNavigate?: () => void;
  counts?: AdminCounts;
}) {
  const pathname = usePathname();
  const [closed, setClosed] = useState<string[]>(savedClosed);
  const waiting = waitingByGroup(counts);
  const toggle = (group: string) => {
    const next = closed.includes(group) ? closed.filter((g) => g !== group) : [...closed, group];
    setClosed(next);
    try {
      localStorage.setItem(RAIL_KEY, JSON.stringify(next));
    } catch {
      // Private mode: kept for this tab only.
    }
  };
  return (
    <nav aria-label="Admin pages" className={cn("grid", compact ? "gap-4" : "gap-2")}>
      {railGroups().map(({ group, pages }) => {
        const here = pages.some((page) => isCurrentPage(page, pathname));
        const open = compact || here || !closed.includes(group);
        const id = `rail-${group.replaceAll(" ", "-").toLowerCase()}`;
        return (
          <div key={group} className="grid gap-0.5">
            {compact ? (
              <p className="sr-only">{group}</p>
            ) : (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => !here && toggle(group)}
                className="flex min-h-8 items-center gap-1.5 rounded-md px-2 text-left text-[13px] font-bold text-ad-muted hover:bg-ad-raised hover:text-ad-ink"
              >
                <ChevronRight aria-hidden="true" className={cn("size-3.5 transition-transform motion-reduce:transition-none", open && "rotate-90")} />
                <span className="flex-1">{group}</span>
                {!open && (waiting[group] ?? 0) > 0 && (
                  <span className="ad-num rounded-full bg-ad-amber-soft px-1.5 text-xs font-semibold text-ad-amber-ink">
                    {waiting[group]} waiting
                  </span>
                )}
              </button>
            )}
            {open && (
              <div id={id} className="grid gap-0.5">
                {pages.map((page) => {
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
                        "flex min-h-10 items-center gap-2.5 rounded-full px-3 font-semibold text-ad-ink hover:bg-ad-raised",
                        current && "bg-ad-green font-bold text-ad-on-fill hover:bg-ad-green",
                        compact && "justify-center",
                      )}
                    >
                      <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                      {!compact && page.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function WorkRail({ compact, onNavigate, counts }: RailProps) {
  return <PageLinks compact={compact} onNavigate={onNavigate} counts={counts} />;
}

/**
 * UI42-1 (ops-console-ux-principles rule 1): what needs a person, on every
 * page, most urgent first. Each count opens the filtered list. Nothing
 * waiting is calm: no amber.
 */
export function WaitingStrip({ counts, failed }: Pick<RailProps, "counts" | "failed">) {
  const lines = counts ? waitingLines(counts) : [];
  return (
    <section aria-label="Waiting" className="flex min-w-0 items-center gap-3 border-b border-ad-line bg-ad-surface px-4 py-2 md:px-6">
      <h2 className="shrink-0 text-sm font-bold text-ad-muted">Waiting</h2>
      {failed && !counts ? (
        <p className="text-sm text-ad-muted">Counts unavailable. The pages still work.</p>
      ) : !counts ? (
        <p className="sr-only">Loading waiting work</p>
      ) : lines.length === 0 ? (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ad-green">
          <CircleCheck aria-hidden="true" className="size-4" />
          Nothing is waiting.
        </p>
      ) : (
        <ul className="-my-1 flex min-w-0 gap-2 overflow-x-auto py-1">
          {lines.map((line) => (
            <li key={line.key} className="shrink-0">
              <Link
                href={line.href}
                className="flex min-h-9 items-center gap-2 rounded-full bg-ad-amber-soft py-1 pr-3.5 pl-1.5 text-sm font-semibold text-ad-amber-ink hover:ring-2 hover:ring-ad-amber"
              >
                <span className="ad-num grid min-w-7 place-content-center rounded-full bg-ad-amber px-1.5 text-sm font-extrabold text-on-sodium">
                  {line.count}
                </span>
                {line.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

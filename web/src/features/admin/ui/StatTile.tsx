/**
 * UI3-3 A figure with its label. "warning" is for something that waits on an
 * admin (warning-soft ground, warning border); "clear" says All clear instead
 * of a lonely zero. The tone is also written as a word, never colour alone.
 */
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export type StatTone = "default" | "warning" | "clear";

type StatTileProps = {
  label: string;
  value: ReactNode;
  unit?: string;
  href?: string;
  tone?: StatTone;
  icon?: ReactNode;
  /** A short line under the label, e.g. "waiting" or "since 6 AM". */
  hint?: ReactNode;
  className?: string;
};

export function StatTile({ label, value, unit, href, tone = "default", icon, hint, className }: StatTileProps) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className={cn("text-label", tone === "warning" ? "text-warning" : "text-muted")}>{label}</span>
        {icon && (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-8 place-items-center rounded-control",
              tone === "warning" ? "bg-surface/70 text-warning" : "bg-brand-soft text-brand-strong",
            )}
          >
            {icon}
          </span>
        )}
      </span>
      {tone === "clear" ? (
        <span className="flex items-center gap-1.5 text-heading text-brand">
          <CircleCheck aria-hidden="true" className="size-5" />
          All clear
        </span>
      ) : (
        <span className="flex items-baseline gap-1.5">
          <span className="text-display tabular-nums">{value}</span>
          {unit && <span className="text-sm font-bold text-muted">{unit}</span>}
        </span>
      )}
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </>
  );
  const look = cn(
    "grid min-h-32 content-between gap-3 rounded-card border p-4 xl:p-5",
    tone === "warning" ? "border-warning bg-warning-soft" : "border-line bg-surface",
    href && "transition-shadow hover:shadow-raised",
    className,
  );
  return href ? (
    <Link href={href} data-tone={tone} className={look}>
      {body}
    </Link>
  ) : (
    <div data-tone={tone} className={look}>
      {body}
    </div>
  );
}

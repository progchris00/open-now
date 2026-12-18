/**
 * UI38-1: building blocks for the rider app, in the admin look. Status never
 * relies on colour alone; money uses tabular figures and never clips.
 */
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { type ReactNode, useId } from "react";

import { cn } from "@/lib/cn";

/** The one card a screen leads with. */
export function HeroCard({ children, tone = "plain", className }: { children: ReactNode; tone?: "plain" | "green"; className?: string }) {
  return (
    <section
      className={cn(
        "grid gap-4 rounded-card border p-5 shadow-raised",
        tone === "green" ? "border-brand/25 bg-brand-soft/60" : "border-line bg-surface",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** A quieter section under the hero: a small heading, then content. */
export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("grid gap-3 rounded-card border border-line bg-surface p-4", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A label over a figure. The figure shrinks on narrow tiles rather than clip. */
export function Stat({ label, value, hint, tone, className }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "amber"; className?: string }) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1 rounded-control p-3", tone === "amber" ? "bg-warning-soft" : "bg-canvas", className)}>
      <span className="text-xs leading-tight font-medium text-muted">{label}</span>
      <span className="r-num r-display min-w-0 text-xl leading-tight font-bold whitespace-nowrap">{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

const PILL = {
  green: "bg-brand-soft text-brand-strong",
  amber: "bg-warning-soft text-warning",
  red: "bg-danger-soft text-danger",
  neutral: "bg-canvas text-muted",
} as const;

export function StatusPill({ tone, children, dot = true }: { tone: keyof typeof PILL; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", PILL[tone])}>
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const BANNER = {
  info: ["border-info/25 bg-info-soft text-info", Info],
  amber: ["border-warning/30 bg-warning-soft text-warning", TriangleAlert],
  red: ["border-danger/30 bg-danger-soft text-danger", CircleAlert],
} as const;

/** A notice with an icon, a short title and what to do. */
export function Banner({ tone, title, children, action }: { tone: keyof typeof BANNER; title: string; children?: ReactNode; action?: ReactNode }) {
  const [style, Icon] = BANNER[tone];
  const id = useId();
  return (
    <div role="status" aria-labelledby={id} className={cn("flex gap-3 rounded-control border p-3 text-sm", style)}>
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="grid gap-1">
        <p id={id} className="font-semibold">
          {title}
        </p>
        {children && <p className="text-ink/80">{children}</p>}
        {action && <div className="font-semibold">{action}</div>}
      </div>
    </div>
  );
}

/** What's happening when there's nothing to show, and what to do. */
export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
      {icon && <div className="mb-1 grid size-14 place-items-center rounded-full bg-brand-soft text-brand">{icon}</div>}
      <h2 className="text-base font-semibold">{title}</h2>
      {hint && <p className="max-w-xs text-sm text-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * UI41 rider building blocks: page columns, readouts and the action dock.
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * A page: one working column (max 640 px), plus a summary column from
 * 1280 px. On phones the summary follows the main content.
 */
export function RiderColumns({ children, aside, className }: { children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "mx-auto grid w-full max-w-[40rem] gap-5 xl:max-w-none xl:grid-cols-[minmax(0,40rem)_20rem] xl:items-start xl:justify-center xl:gap-10",
        className,
      )}
    >
      <div className="grid min-w-0 content-start gap-5">{children}</div>
      {aside && <div className="grid min-w-0 content-start gap-4 xl:sticky xl:top-24">{aside}</div>}
    </div>
  );
}

/**
 * UI83: the rider page frame (Ride, Wallet, Orders, Messages, Me): one centred
 * column, 40rem on phones and up to 56rem on desktop; summaries sit inline.
 */
export function RiderPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto grid w-full max-w-[40rem] grid-cols-[minmax(0,1fr)] content-start gap-5 lg:max-w-[56rem]", className)}>{children}</div>;
}

/** A label above one figure. Money and counts use tabular figures. */
export function Readout({
  label,
  value,
  size = "md",
  tone,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  size?: "sm" | "md" | "lg";
  tone?: "sodium" | "brand";
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1", className)}>
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p
        className={cn(
          "r-num leading-none font-extrabold break-words",
          size === "lg" ? "text-hero" : size === "md" ? "text-readout" : "text-[1.3125rem]",
          tone === "sodium" && "text-sodium-ink",
          tone === "brand" && "text-brand-strong",
        )}
      >
        {value}
      </p>
      {hint}
    </div>
  );
}

/** A flat panel on the canvas: no border, no shadow; spacing groups it. */
export function Panel({ children, className, as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" } & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn("grid gap-4 rounded-card bg-surface p-5", className)} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * The one next action, under the thumb. Phone: floats above the tab bar
 * (the shell adds bottom room when a dock is on the page). Desktop: at the
 * bottom of the working column and sticks while scrolling.
 */
export function ActionDock({ children, label = "Next action" }: { children: ReactNode; label?: string }) {
  return (
    <>
      <div
        role="region"
        data-dock=""
        aria-label={label}
        className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mx-auto grid max-w-xl gap-2 rounded-dock bg-surface p-2 shadow-float lg:sticky lg:inset-x-auto lg:bottom-6 lg:mx-0 lg:max-w-none"
      >
        {children}
      </div>
    </>
  );
}

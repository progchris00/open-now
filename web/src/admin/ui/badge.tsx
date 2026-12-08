import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Amber only for "a person is needed"; red only when something is wrong. */
export type Tone = "neutral" | "green" | "amber" | "red" | "blue";

const TONES: Record<Tone, string> = {
  neutral: "bg-ad-raised text-ad-muted border border-ad-line",
  green: "bg-ad-green-soft text-ad-green",
  amber: "bg-ad-amber-soft text-ad-amber-ink",
  red: "bg-ad-red-soft text-ad-red",
  blue: "bg-ad-blue-soft text-ad-blue",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-semibold", TONES[tone], className)}>
      {children}
    </span>
  );
}

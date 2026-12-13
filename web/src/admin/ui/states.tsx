import { RotateCw } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { IconButton } from "./button";

const WIDTHS = ["w-full", "w-5/6", "w-2/3", "w-3/4"];

/** Grey bars in the shape of what is loading; read as one status. */
export function Skeleton({ lines = 3, label = "Loading", className }: { lines?: number; label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn("grid gap-2", className)}>
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} className={cn("h-4 animate-pulse rounded bg-ad-line", WIDTHS[index % WIDTHS.length])} />
      ))}
    </div>
  );
}

/** An empty screen says what to do next. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-2 rounded-xl border border-dashed border-ad-line p-6">
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  );
}

/** What went wrong, and a way to try again. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="grid justify-items-start gap-2 rounded-xl bg-ad-red-soft p-4 text-ad-red">
      <p className="font-semibold">{message}</p>
      {onRetry && (
        <IconButton label="Try again" className="border border-ad-line" onClick={onRetry}>
          <RotateCw aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </div>
  );
}

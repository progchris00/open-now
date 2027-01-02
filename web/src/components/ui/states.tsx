"use client";

import type { ReactNode } from "react";

import { Button } from "./button";
import { useT } from "@/i18n/I18nProvider";

/** UI3-11: `skeleton` shows placeholder bars where the content will land
 * (the label is still read out); without it, the label alone. */
export function LoadingState({ label: given, skeleton = false }: { label?: string; skeleton?: boolean }) {
  const t = useT();
  const label = given ?? t("Loading…");
  if (skeleton) {
    return (
      <div role="status" aria-busy="true" aria-label={label} className="grid gap-3 py-2">
        <span className="sr-only">{label}</span>
        {[0, 1, 2].map((row) => (
          <div key={row} data-skeleton className="grid gap-2.5 rounded-card border border-line bg-surface p-5">
            <span className="h-4 w-1/3 animate-pulse rounded-full bg-canvas motion-reduce:animate-none" />
            <span className="h-3 w-2/3 animate-pulse rounded-full bg-canvas motion-reduce:animate-none" />
            <span className="h-3 w-1/2 animate-pulse rounded-full bg-canvas motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <p className="py-8 text-center text-muted" role="status" aria-busy="true">
      {label}
    </p>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-2 py-8 text-center" role="status">
      <p className="font-bold">{title}</p>
      {children && <div className="text-muted">{children}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const t = useT();
  return (
    <div className="grid justify-items-center gap-3 py-8 text-danger" role="alert">
      <p>{message}</p>
      {onRetry && (
        <Button variant="dark" onClick={onRetry}>
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}

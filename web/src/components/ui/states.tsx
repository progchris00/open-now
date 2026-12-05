import type { ReactNode } from "react";

import { Button } from "./button";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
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
  return (
    <div className="grid justify-items-center gap-3 py-8 text-danger" role="alert">
      <p>{message}</p>
      {onRetry && (
        <Button variant="dark" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

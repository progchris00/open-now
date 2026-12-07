/**
 * UI3-3 One page header for every admin page: an optional eyebrow, the
 * title, one purpose line, actions on the right and an optional row below
 * (filters, tabs, a status).
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
};

export function PageHeader({ title, description, eyebrow, actions, children, className }: PageHeaderProps) {
  return (
    <header className={cn("grid gap-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="grid max-w-3xl min-w-0 gap-1">
          {eyebrow && <p className="text-label text-muted">{eyebrow}</p>}
          <h1 className="text-title">{title}</h1>
          {description && <p className="text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

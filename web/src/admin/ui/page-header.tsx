/**
 * UI5-7: every admin page opens the same way: the title (Instrument Sans), one line
 * on what the page is for, the page's main action on the right, and its
 * filters in one row underneath. Same spacing and rule on every page.
 */
import type { ReactNode } from "react";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  /** The page's main action(s), right-aligned (wraps under on phones). */
  actions?: ReactNode;
  /** Filters or a one-line summary, in a row under the title. */
  children?: ReactNode;
  id?: string;
};

export function PageHeader({ title, description, actions, children, id }: Props) {
  return (
    // UI43-2: a compact page line under the page tabs: no rule, no big header block.
    <header className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid min-w-0 gap-0.5">
          <h1 id={id} className="text-[22px] leading-tight font-extrabold">
            {title}
          </h1>
          {description && <p className="max-w-[70ch] text-sm text-ad-muted max-sm:line-clamp-1">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="flex flex-wrap items-end gap-3">{children}</div>}
    </header>
  );
}

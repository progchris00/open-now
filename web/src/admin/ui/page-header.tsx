/**
 * UI5-7: every admin page opens the same way: the title (Poppins), one line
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
    <header className="grid gap-4 border-b border-ad-line pb-5 max-sm:gap-3 max-sm:pb-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <h1 id={id} className="text-[24px] leading-tight font-bold sm:text-[28px] md:text-[32px]">
            {title}
          </h1>
          {description && <p className="max-w-[70ch] text-ad-muted max-sm:line-clamp-1 max-sm:text-sm">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="flex flex-wrap items-end gap-3">{children}</div>}
    </header>
  );
}

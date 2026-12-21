"use client";

/**
 * A modal: a bottom sheet on phones, a centered dialog from md up (the
 * sample layout's item sheet / item dialog). Escape or the backdrop closes it;
 * focus moves into it when it opens.
 */
import { type ReactNode, useEffect, useId, useRef } from "react";

import { cn } from "@/lib/cn";

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
};

export function Dialog({ title, onClose, children, className }: DialogProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  // Focus moves in once, when the dialog opens; typing must stay in fields.
  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-scrim/40"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative max-h-[90vh] w-full overflow-y-auto rounded-t-card bg-surface p-5 md:max-w-lg md:rounded-card",
          className,
        )}
      >
        <h2 id={titleId} className="pr-10 text-xl font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-control px-2 py-1 text-muted hover:bg-canvas"
        >
          Close
        </button>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

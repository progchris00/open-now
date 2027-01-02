"use client";

/**
 * A modal: a bottom sheet on phones, a centered dialog from md up (the
 * sample layout's item sheet / item dialog). Escape or the backdrop closes it;
 * focus moves into it when it opens.
 */
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/cn";
import { useT } from "@/i18n/I18nProvider";

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
};

export function Dialog({ title, onClose, children, className }: DialogProps) {
  const t = useT();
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

  // UI87-6: on <body>, so no parent stacking context (an isolate, a transform)
  // can put a fixed bar, such as the rider's bottom nav, over it.
  const sheet = (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <button
        type="button"
        aria-label={t("Close")}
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
        <h2 id={titleId} className="pr-12 text-xl font-bold">
          {title}
        </h2>
        {/* UI80: an X icon, not the word; the name stays "Close". */}
        <button
          type="button"
          aria-label={t("Close")}
          title={t("Close")}
          onClick={onClose}
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand pointer-coarse:size-12"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
  return typeof document === "undefined" ? sheet : createPortal(sheet, document.body);
}

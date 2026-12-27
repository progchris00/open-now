"use client";

/** UI9-3: a centred dialog for wide content; full screen on phones. */
import { X } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";

import { IconButton } from "./button";
import { useFocusTrap } from "./focus";

/** size "sm" (UI35): a short form, about 28rem wide, sized to its content on phones too. */
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  size = "lg",
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  size?: "sm" | "lg";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useFocusTrap(ref, true, onClose);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center sm:p-4">
      <div aria-hidden="true" className="ad-fade absolute inset-0 bg-black/40 print:hidden" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className={
          size === "sm"
            ? "relative flex max-h-[90vh] w-[calc(100%-2rem)] flex-col rounded-2xl bg-ad-surface text-ad-ink shadow-2xl sm:max-w-md"
            : "relative flex h-full w-full max-w-4xl flex-col bg-ad-surface text-ad-ink shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-2xl"
        }
      >
        <div className="flex items-start justify-between gap-3 border-b border-ad-line px-5 py-3">
          <div className="grid min-w-0 gap-0.5">
            <h2 id={id} className="text-lg font-bold">
              {title}
            </h2>
            {subtitle && <div className="text-sm text-ad-muted">{subtitle}</div>}
          </div>
          <IconButton label="Close" onClick={onClose} className="print:hidden">
            <X aria-hidden="true" className="size-5" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

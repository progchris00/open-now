"use client";

/** UI4: detail on the right; the list stays in view. A full sheet on phones. */
import { X } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";

import { IconButton } from "./button";
import { useFocusTrap } from "./focus";

type DrawerProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** UI25-1: the phone menu slides in from the left. */
  side?: "left" | "right";
};

export function Drawer({ title, onClose, children, footer, side = "right" }: DrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useFocusTrap(ref, true, onClose);
  return (
    <div className={side === "left" ? "fixed inset-0 z-50 flex justify-start" : "fixed inset-0 z-50 flex justify-end"}>
      <div aria-hidden="true" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className={side === "left" ? "relative flex h-full w-[min(20rem,86vw)] flex-col bg-ad-surface text-ad-ink shadow-2xl motion-safe:animate-[ad-slide-left_160ms_ease-out]" : "relative flex h-full w-full flex-col bg-ad-surface text-ad-ink shadow-2xl motion-safe:animate-[ad-slide_160ms_ease-out] sm:w-[440px]"}
      >
        <header className="flex items-center justify-between gap-2 border-b border-ad-line px-5 py-3">
          <h2 id={id} className="text-lg font-bold">
            {title}
          </h2>
          <IconButton label="Close" onClick={onClose}>
            <X aria-hidden="true" className="size-5" />
          </IconButton>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap gap-2 border-t border-ad-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

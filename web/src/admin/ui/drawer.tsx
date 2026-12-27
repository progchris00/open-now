"use client";

/**
 * UI4: detail beside the list. UI43-2: from 1280 px it is a pane docked to the
 * right under the bars: not modal, no backdrop, so the list keeps working
 * (j/k, clicks, scroll); Esc closes and focus goes back to the row. Below
 * 1280 px it is a modal sheet (a full sheet on phones) with the focus trapped.
 */
import { X } from "lucide-react";
import { type ReactNode, useId, useRef, useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";

import { IconButton } from "./button";
import { useFocusTrap } from "./focus";

type DrawerProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** UI25-1: a sheet from the left (kept for menus). */
  side?: "left" | "right";
  /** UI43-3: a wider pane (orders) from 1280 px. */
  wide?: boolean;
  /** UI43-3: one line under the title (e.g. "Kape Kalibo, waiting 25 min"). */
  subtitle?: ReactNode;
};

const DOCK = "(min-width: 1280px)";

function subscribe(change: () => void) {
  const query = globalThis.matchMedia?.(DOCK);
  query?.addEventListener?.("change", change);
  return () => query?.removeEventListener?.("change", change);
}

/** True from 1280 px (and never on the server or without matchMedia). */
export function useDocked(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => Boolean(globalThis.matchMedia?.(DOCK)?.matches),
    () => false,
  );
}

export function Drawer({ title, onClose, children, footer, side = "right", wide = false, subtitle }: DrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const docked = useDocked() && side === "right";
  useFocusTrap(ref, true, onClose, !docked);
  const panel = (
    <div
      ref={ref}
      role="dialog"
      aria-modal={docked ? undefined : true}
      aria-labelledby={id}
      tabIndex={-1}
      className={cn(
        "flex flex-col bg-ad-surface text-ad-ink",
        docked
          ? cn("fixed top-14 right-0 bottom-0 z-20 border-l border-ad-line", wide ? "w-[32rem] 2xl:w-[36rem]" : "w-[28rem]")
          : side === "left"
            ? "relative h-full w-[min(20rem,86vw)] shadow-2xl motion-safe:animate-[ad-slide-left_160ms_ease-out]"
            : cn("relative h-full w-full shadow-2xl motion-safe:animate-[ad-slide_160ms_ease-out]", wide ? "sm:w-[36rem]" : "sm:w-[440px]"),
      )}
    >
      <header className="flex items-center justify-between gap-2 border-b border-ad-line px-5 py-3">
        <div className="grid min-w-0 gap-0.5">
          <h2 id={id} className="truncate text-lg font-bold">
            {title}
          </h2>
          {subtitle && <div className="text-sm text-ad-muted">{subtitle}</div>}
        </div>
        <IconButton label="Close" onClick={onClose}>
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </header>
      <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <footer className="flex flex-wrap gap-2 border-t border-ad-line px-5 py-3">{footer}</footer>}
    </div>
  );
  if (docked) return <div data-pane={wide ? "wide" : "narrow"}>{panel}</div>;
  return (
    <div className={side === "left" ? "fixed inset-0 z-50 flex justify-start" : "fixed inset-0 z-50 flex justify-end"}>
      <div data-backdrop aria-hidden="true" className="ad-fade absolute inset-0 bg-black/30" onClick={onClose} />
      {panel}
    </div>
  );
}

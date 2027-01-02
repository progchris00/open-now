"use client";

/**
 * UI84-4: accept an offer by holding, so a bump on the road never accepts
 * one. A touch or click must stay down for HOLD_MS while a fill sweeps
 * across; letting go early rolls it back. A keyboard or screen-reader press
 * is deliberate already, so it accepts at once.
 */
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

export const HOLD_MS = 600;

export function HoldToAccept({
  label,
  onConfirm,
  disabled = false,
  className,
  buttonRef,
}: {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => stop, []);

  const confirm = () => {
    stop();
    setDone(true);
    globalThis.navigator?.vibrate?.(40);
    onConfirm();
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-disabled={disabled || undefined}
      data-holding={holding ? "" : undefined}
      onPointerDown={(event) => {
        if (disabled || event.button > 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setHolding(true);
        globalThis.navigator?.vibrate?.(15);
        timer.current = setTimeout(confirm, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        // detail 0: Enter, Space or a screen reader's activate. Pointer presses go through the hold.
        if (!disabled && event.detail === 0) confirm();
      }}
      className={cn(
        "group relative isolate flex min-h-16 w-full touch-manipulation items-center justify-center gap-2 overflow-hidden rounded-dock bg-brand text-lg font-extrabold text-on-fill select-none [-webkit-touch-callout:none]",
        disabled && "opacity-50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 -z-10 origin-left bg-brand-strong",
          holding || done ? "scale-x-100 transition-transform duration-[600ms] ease-linear" : "scale-x-0 transition-transform duration-200 ease-out",
        )}
      />
      {done && <Check aria-hidden="true" className="m-pop size-6" />}
      <span>{label}</span>
    </button>
  );
}

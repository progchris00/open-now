"use client";

/**
 * UI41: confirm money and proof steps (Paid the shop, Cash collected,
 * Delivered) with a swipe, so a stray tap never records them. Without a
 * swipe (gloves, keyboard, screen reader) the same control asks for two
 * presses: the first arms it ("Press again to confirm") for 4 seconds.
 * A short swipe springs back.
 */
import { ChevronsRight } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

const DONE = 0.85;
const ARM_MS = 4_000;

export function SwipeToConfirm({
  label,
  onConfirm,
  disabled = false,
  tone = "brand",
  className,
}: {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  tone?: "brand" | "danger";
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  const track = useRef<HTMLButtonElement>(null);
  // The thumb's offset lives in a CSS variable, not React state.
  const setOffset = (px: number) => track.current?.style.setProperty("--swipe-x", `${px}px`);
  const start = useRef<{ x: number; width: number; left: number } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), ARM_MS);
    return () => clearTimeout(timer);
  }, [armed]);

  const confirm = () => {
    setArmed(false);
    setOffset(0);
    globalThis.navigator?.vibrate?.(30);
    onConfirm();
  };

  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const box = event.currentTarget.getBoundingClientRect();
    start.current = { x: event.clientX, width: box.width, left: box.left };
    dragged.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const moved = event.clientX - start.current.x;
    if (Math.abs(moved) > 6) dragged.current = true;
    setOffset(Math.max(0, Math.min(start.current.width - 64, moved)));
  };
  const up = (event: PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const moved = event.clientX - start.current.x;
    const reached = moved / (start.current.width - 64) >= DONE;
    start.current = null;
    if (reached) confirm();
    else setOffset(0);
  };

  return (
    <button
      ref={track}
      type="button"
      aria-label={`${label}. Swipe, or press twice, to confirm`}
      aria-disabled={disabled || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        start.current = null;
        setOffset(0);
      }}
      onClick={() => {
        // A drag ends in a click too: only a press (no drag) counts here.
        if (disabled || dragged.current) {
          dragged.current = false;
          return;
        }
        if (armed) confirm();
        else setArmed(true);
      }}
      className={cn(
        "relative isolate flex min-h-16 w-full touch-pan-y items-center overflow-hidden rounded-dock p-1.5 text-left font-bold select-none",
        tone === "danger" ? "bg-danger text-surface" : "bg-brand text-on-fill",
        disabled && "opacity-50",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 -z-10 w-[calc(var(--swipe-x,0px)+4rem)] bg-black/15"
      />
      <span
        aria-hidden="true"
        className="grid size-[3.25rem] shrink-0 translate-x-[var(--swipe-x,0px)] place-items-center rounded-full bg-surface text-brand-strong shadow-float"
      >
        <ChevronsRight className="size-6" />
      </span>
      <span className="min-w-0 flex-1 px-4 text-center text-[1.0625rem] leading-tight">
        {armed ? "Press again to confirm" : label}
      </span>
    </button>
  );
}

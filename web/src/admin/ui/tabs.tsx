"use client";

import { type KeyboardEvent, useRef } from "react";

import { cn } from "@/lib/cn";

type Tab<T extends string> = { value: T; label: string; count?: number };

type TabsProps<T extends string> = {
  label: string;
  tabs: Tab<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** Arrow keys move between tabs; a count shows waiting work. */
export function Tabs<T extends string>({ label, tabs, value, onChange }: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + tabs.length) % tabs.length;
    onChange(tabs[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      // UI9-1: still scrolls sideways on small screens, without a visible bar; the edge fades.
      className="flex gap-1 overflow-x-auto border-b border-ad-line [scrollbar-width:none] max-md:[mask-image:linear-gradient(to_right,black_85%,transparent)] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab, index) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(event) => onKey(event, index)}
            className={cn(
              "-mb-px flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-semibold",
              selected ? "border-ad-green text-ad-ink" : "border-transparent text-ad-muted hover:text-ad-ink",
            )}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span className="ad-num rounded-md bg-ad-amber-soft px-1.5 text-sm text-ad-amber-ink">{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

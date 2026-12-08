"use client";

/**
 * UI4-2 Quick search (Ctrl K or ⌘K, or /): jump to any page, or open an
 * order by its number. Arrow keys choose, Enter opens, Esc closes.
 */
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { useFocusTrap } from "../ui/focus";
import { PAGES } from "./routes";

type Result = { label: string; href: string; hint: string };

export function results(query: string): Result[] {
  const wanted = query.trim().toLowerCase();
  const order = wanted.match(/^#?(\d{1,9})$/);
  const list: Result[] = order
    ? [{ label: `Order #${order[1]}`, href: `/admin/orders?open=order-${order[1]}`, hint: "Open order" }]
    : [];
  return [
    ...list,
    ...PAGES.filter((page) => !wanted || page.label.toLowerCase().includes(wanted) || page.group.toLowerCase().includes(wanted)).map(
      (page) => ({ label: page.label, href: page.href, hint: page.group }),
    ),
  ];
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  useFocusTrap(ref, true, onClose);
  const list = useMemo(() => results(query), [query]);
  const current = Math.min(active, Math.max(list.length - 1, 0));
  const go = (result: Result | undefined) => {
    if (!result) return;
    onClose();
    router.push(result.href);
  };
  return (
    <div className="fixed inset-0 z-[65] grid items-start justify-items-center p-4 pt-[12vh]">
      <div aria-hidden="true" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Quick search"
        className="relative grid w-full max-w-lg overflow-hidden rounded-2xl bg-ad-surface text-ad-ink shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-ad-line px-4">
          <Search aria-hidden="true" className="size-5 text-ad-muted" />
          <input
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={list.length ? `${id}-${current}` : undefined}
            aria-label="Search pages or type an order number"
            placeholder="Search pages or type an order number"
            className="min-h-14 flex-1 bg-transparent text-base outline-none placeholder:text-ad-muted"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive((current + step + list.length) % Math.max(list.length, 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                go(list[current]);
              }
            }}
          />
        </div>
        <ul id={`${id}-list`} role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto p-2">
          {list.length === 0 && <li className="px-3 py-2 text-ad-muted">No page matches “{query}”.</li>}
          {list.map((result, index) => (
            <li
              key={result.href}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === current}
              onMouseEnter={() => setActive(index)}
              onClick={() => go(result)}
              className={cn(
                "flex cursor-pointer items-center justify-between rounded-lg px-3 py-2",
                index === current && "bg-ad-green-soft",
              )}
            >
              <span className="font-semibold">{result.label}</span>
              <span className="text-sm text-ad-muted">{result.hint}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

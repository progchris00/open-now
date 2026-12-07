"use client";

/**
 * UI3-2 Command menu: Ctrl/⌘ K from any admin page. Jumps to a page, a
 * setting by its label, or an order by its number. Arrow keys move the
 * choice, Enter goes, Escape closes. A combobox with a grouped listbox.
 */
import { CornerDownLeft, Hash, Search, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";

import { knownSettings } from "@/features/admin/settings/catalog";
import { cn } from "@/lib/cn";

import { NAV } from "./nav";

type Item = { id: string; label: string; hint: string; href: string; icon: ReactNode };
type Group = { name: string; items: Item[] };

const SETTINGS = knownSettings();
const MAX_SETTINGS = 6;

function results(query: string): Group[] {
  const q = query.trim().toLowerCase();
  const groups: Group[] = [];
  const number = /^#?(\d{1,9})$/.exec(q)?.[1];
  if (number) {
    groups.push({
      name: "Orders",
      items: [
        {
          id: `order-${number}`,
          label: `Open order #${number}`,
          hint: "Order",
          href: `/admin/orders?id=${number}`,
          icon: <Hash aria-hidden="true" className="size-4" />,
        },
      ],
    });
  }
  const pages = NAV.admin
    .filter((item) => !q || item.label.toLowerCase().includes(q) || item.group?.toLowerCase().includes(q))
    .map((item) => {
      const Icon = item.icon;
      return {
        id: `page-${item.href}`,
        label: item.label,
        hint: item.group ?? "Page",
        href: item.href,
        icon: Icon ? <Icon aria-hidden="true" className="size-4" /> : null,
      };
    });
  if (pages.length) groups.push({ name: "Pages", items: pages });
  if (q.length >= 2) {
    const settings = SETTINGS.filter((s) => s.label.toLowerCase().includes(q) || s.key.includes(q.replaceAll(" ", "_")))
      .slice(0, MAX_SETTINGS)
      .map((s) => ({
        id: `setting-${s.key}`,
        label: s.label,
        hint: s.key,
        href: `/admin/settings#setting-${s.key}`,
        icon: <SlidersHorizontal aria-hidden="true" className="size-4" />,
      }));
    if (settings.length) groups.push({ name: "Settings", items: settings });
  }
  return groups;
}

/** Ctrl/⌘ K anywhere opens the menu. */
export function useCommandShortcut(open: () => void) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  }, [open]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        latest.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

export function CommandMenu({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const listId = useId();
  const groups = useMemo(() => results(query), [query]);
  const flat = groups.flatMap((group) => group.items);
  const current = Math.min(active, Math.max(flat.length - 1, 0));
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    input.current?.focus();
  }, []);

  function go(item: Item | undefined) {
    if (!item) return;
    router.push(item.href);
    onClose();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(Math.min(current + 1, flat.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(flat[current]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  // Where each group's options start in the flat list.
  const starts = groups.map((_, at) => groups.slice(0, at).reduce((sum, group) => sum + group.items.length, 0));
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-scrim/40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-xl overflow-hidden rounded-card border border-line bg-surface shadow-overlay"
      >
        <h2 id={titleId} className="sr-only">
          Go to
        </h2>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search aria-hidden="true" className="size-5 shrink-0 text-muted" />
          <input
            ref={input}
            role="combobox"
            aria-label="Search pages, settings or an order number"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={flat.length ? optionId(current) : undefined}
            value={query}
            placeholder="Search pages, settings or an order number"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="min-w-0 flex-1 bg-transparent py-4 text-ink placeholder:text-muted focus-visible:outline-none"
          />
          <kbd className="hidden rounded border border-line px-1.5 text-xs text-muted sm:inline">Esc</kbd>
        </div>
        {/* Options are chosen from the input (aria-activedescendant), so the
            list itself is not a tab stop. */}
        <div role="listbox" id={listId} aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
          {flat.length === 0 && (
            <p role="status" className="px-3 py-8 text-center text-sm text-muted">
              Nothing matches “{query.trim()}”. Try a page name, a setting or an order number.
            </p>
          )}
          {groups.map((group, groupAt) => (
            <div key={group.name} role="group" aria-labelledby={`${listId}-${group.name}`} className="py-1">
              <p id={`${listId}-${group.name}`} className="px-3 py-1 text-label text-muted">
                {group.name}
              </p>
              {group.items.map((item, itemAt) => {
                const mine = starts[groupAt] + itemAt;
                const selected = mine === current;
                return (
                  <div
                    key={item.id}
                    id={optionId(mine)}
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => setActive(mine)}
                    onClick={() => go(item)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-control px-3 py-2.5 text-sm",
                      selected ? "bg-brand-soft text-brand-strong" : "text-ink",
                    )}
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-control bg-canvas text-muted">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-bold">{item.label}</span>
                    <span aria-hidden="true" className="truncate font-mono text-xs text-muted">
                      {item.hint}
                    </span>
                    {selected && <CornerDownLeft aria-hidden="true" className="size-4 shrink-0" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

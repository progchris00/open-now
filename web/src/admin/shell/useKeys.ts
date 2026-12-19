"use client";

/**
 * UI4-2 Keyboard: Ctrl K, ⌘K or / opens quick search; g then a letter
 * goes to a page (g o orders, g a approvals…). Ignored while typing.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { PAGES } from "./routes";

function typing(target: EventTarget | null): boolean {
  const node = target as HTMLElement | null;
  return Boolean(node && (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName)));
}

/** UI31-4: the table's row buttons (first cell), in the page's main table. */
function rowButtons(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("tbody tr td:first-child button, tbody tr td:first-child a")).filter(
    (el) => !el.closest("[hidden], [aria-hidden='true']") && (el.checkVisibility?.() ?? true),
  );
}

function moveRow(step: 1 | -1) {
  const rows = rowButtons();
  if (!rows.length) return false;
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const next = at === -1 ? (step === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, at + step));
  rows[next].focus();
  rows[next].scrollIntoView?.({ block: "nearest" });
  return true;
}

export function useAdminKeys(openSearch: () => void, openHelp: () => void = () => undefined) {
  const router = useRouter();
  useEffect(() => {
    let pendingG = 0;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      if (event.key === "/") {
        event.preventDefault();
        openSearch();
        return;
      }
      // UI31-4: nothing else while a dialog is open.
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.key === "?") {
        event.preventDefault();
        openHelp();
        return;
      }
      if (event.key === "f" && !pendingG) {
        const filters = document.querySelector<HTMLElement>('[data-shortcut="filters"]');
        if (filters && filters.getAttribute("aria-expanded") !== "true") {
          event.preventDefault();
          filters.click();
        }
        return;
      }
      if ((event.key === "j" || event.key === "k") && !pendingG) {
        if (moveRow(event.key === "j" ? 1 : -1)) event.preventDefault();
        return;
      }
      if (event.key === "g") {
        pendingG = Date.now();
        return;
      }
      if (pendingG && Date.now() - pendingG < 1500) {
        const page = PAGES.find((item) => item.key === event.key);
        pendingG = 0;
        if (page) {
          event.preventDefault();
          router.push(page.href);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router, openSearch, openHelp]);
}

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

export function useAdminKeys(openSearch: () => void) {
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
  }, [router, openSearch]);
}

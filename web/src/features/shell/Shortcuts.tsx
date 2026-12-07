"use client";

/**
 * UI3-11 Keyboard shortcuts for the admin console: "?" opens this sheet,
 * "g" then a letter goes to a page. Keys typed into a field are left alone.
 * Ctrl+K (the search) lives in CommandMenu.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { Dialog } from "@/components/ui/dialog";

/** "g" then the letter: where it goes. */
export const GO_TO: { key: string; label: string; href: string }[] = [
  { key: "d", label: "Dashboard", href: "/admin" },
  { key: "o", label: "Orders", href: "/admin/orders" },
  { key: "t", label: "Today's shops", href: "/admin/shops-today" },
  { key: "a", label: "Approvals", href: "/admin/approvals" },
  { key: "m", label: "Cash & payments", href: "/admin/money" },
  { key: "b", label: "Monthly bills", href: "/admin/bills" },
  { key: "c", label: "Complaints", href: "/admin/complaints" },
  { key: "r", label: "Reports", href: "/admin/reports" },
  { key: "s", label: "Settings", href: "/admin/settings" },
];

/** How long after "g" the letter still counts. */
const CHORD_MS = 1500;

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function useShortcuts(openSheet: () => void) {
  const router = useRouter();
  const latest = useRef({ openSheet, router });
  useEffect(() => {
    latest.current = { openSheet, router };
  }, [openSheet, router]);
  useEffect(() => {
    let armedAt = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (event.key === "?") {
        event.preventDefault();
        latest.current.openSheet();
        return;
      }
      const key = event.key.toLowerCase();
      if (armedAt && Date.now() - armedAt < CHORD_MS) {
        armedAt = 0;
        const target = GO_TO.find((item) => item.key === key);
        if (target) {
          event.preventDefault();
          latest.current.router.push(target.href);
        }
        return;
      }
      armedAt = key === "g" ? Date.now() : 0;
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex items-center gap-1">
      {keys.map((key, index) => (
        <span key={index} className="flex items-center gap-1">
          {index > 0 && <span className="text-xs text-muted">then</span>}
          <kbd className="min-w-7 rounded-control border border-line bg-canvas px-1.5 py-0.5 text-center font-mono text-xs font-bold">
            {key}
          </kbd>
        </span>
      ))}
    </span>
  );
}

function Row({ label, keys }: { label: string; keys: string[] }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt>{label}</dt>
      <dd>
        <Keys keys={keys} />
      </dd>
    </div>
  );
}

export function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} className="md:max-w-lg">
      <div className="grid gap-5 text-sm">
        <section className="grid gap-1">
          <h3 className="text-label text-muted">Anywhere</h3>
          <dl className="divide-y divide-line">
            <Row label="Search pages, settings and orders" keys={["Ctrl K"]} />
            <Row label="Show these shortcuts" keys={["?"]} />
            <Row label="Close a dialog or sheet" keys={["Esc"]} />
          </dl>
        </section>
        <section className="grid gap-1">
          <h3 className="text-label text-muted">Go to a page</h3>
          <dl className="divide-y divide-line">
            {GO_TO.map((item) => (
              <Row key={item.key} label={`Go to ${item.label}`} keys={["g", item.key]} />
            ))}
          </dl>
        </section>
      </div>
    </Dialog>
  );
}

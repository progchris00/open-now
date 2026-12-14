"use client";

/**
 * UI24-2: the bell right of Messages. "Needs you" comes from /api/admin/counts
 * (already polled and refreshed by live events), "Recent activity" is the
 * latest audit entries in plain words. "New" marks entries since you last
 * opened the panel (kept per browser in localStorage).
 */
import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { useAdminCounts, useAudit } from "@/api/admin";

import { phrase } from "../audit/words";
import { formatPhone } from "../ui/phone";

const SEEN_KEY = "openow-admin-notif-seen";

const NEEDS: { key: "approvals" | "needs_rider" | "complaints" | "payments" | "bills_overdue"; href: string; one: string; many: string }[] = [
  { key: "approvals", href: "/admin/approvals", one: "shop or rider waiting for approval", many: "shops or riders waiting for approval" },
  { key: "needs_rider", href: "/admin/orders?view=needs_rider", one: "order needs a rider", many: "orders need a rider" },
  { key: "complaints", href: "/admin/complaints", one: "open complaint", many: "open complaints" },
  { key: "payments", href: "/admin/money?tab=payments", one: "online payment to check", many: "online payments to check" },
  { key: "bills_overdue", href: "/admin/bills?bills=overdue", one: "overdue bill", many: "overdue bills" },
];

function readSeen(): number {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? Date.parse(raw) || Infinity : Infinity;
  } catch {
    return Infinity; // no storage: nothing is marked New
  }
}

function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

export function NotificationsMenu() {
  const counts = useAdminCounts();
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const activity = useAudit("", open, { limit: 8 });
  const [seen, setSeen] = useState<number>(Infinity);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const waiting = NEEDS.reduce((sum, n) => sum + (counts.data?.[n.key] ?? 0), 0);

  const toggle = () => {
    if (open) return setOpenOn(null);
    setSeen(readSeen());
    try {
      localStorage.setItem(SEEN_KEY, new Date().toISOString());
    } catch {
      /* no storage */
    }
    setOpenOn(pathname);
  };
  // Esc closes from anywhere while open; focus goes back to the bell.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenOn(null);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const rows = NEEDS.filter((n) => (counts.data?.[n.key] ?? 0) > 0);

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
        className="relative grid size-10 place-items-center rounded-full border border-ad-line bg-ad-surface text-ad-ink hover:bg-ad-bg"
      >
        <Bell aria-hidden="true" className="size-5" />
        <span className="sr-only">{waiting ? `Notifications, ${waiting} waiting` : "Notifications"}</span>
        {waiting > 0 && (
          <span aria-hidden="true" className="ad-num absolute -top-1 -right-1 min-w-5 rounded-full bg-ad-red px-1 text-center text-xs font-bold text-ad-on-fill">
            {waiting > 9 ? "9+" : waiting}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-2 top-14 z-50 grid max-h-[80vh] gap-4 overflow-y-auto rounded-xl border border-ad-line bg-ad-surface p-3 shadow-xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96"
        >
          <h2 className="text-lg font-bold">Notifications</h2>

          <section aria-labelledby={`${panelId}-needs`} className="grid gap-2">
            <h3 id={`${panelId}-needs`} className="text-sm font-semibold text-ad-muted">
              Needs you
            </h3>
            {counts.isError && !counts.data ? (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                Couldn&apos;t load notifications.
                <button type="button" onClick={() => void counts.refetch()} className="font-semibold text-ad-green hover:underline">
                  Retry
                </button>
              </p>
            ) : !counts.data ? (
              <p className="text-sm text-ad-muted">Loading…</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-ad-muted">Nothing needs you right now.</p>
            ) : (
              <ul aria-label="Needs you" className="grid gap-1">
                {rows.map((n) => {
                  const count = counts.data[n.key];
                  return (
                    <li key={n.key}>
                      <Link href={n.href} onClick={() => setOpenOn(null)} className="flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-ad-raised">
                        <span className="ad-num min-w-7 rounded-full bg-ad-amber-soft px-1.5 text-center text-sm font-bold text-ad-amber-ink">{count}</span>
                        <span>{count === 1 ? n.one : n.many}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby={`${panelId}-recent`} className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id={`${panelId}-recent`} className="text-sm font-semibold text-ad-muted">
                Recent activity
              </h3>
              <Link href="/admin/audit" onClick={() => setOpenOn(null)} className="text-sm font-semibold text-ad-green hover:underline">
                See all in Audit log
              </Link>
            </div>
            {activity.isError ? (
              <p className="text-sm">
                Couldn&apos;t load recent activity.{" "}
                <button type="button" onClick={() => void activity.refetch()} className="font-semibold text-ad-green hover:underline">
                  Retry
                </button>
              </p>
            ) : !activity.data ? (
              <p className="text-sm text-ad-muted">Loading…</p>
            ) : activity.data.length === 0 ? (
              <p className="text-sm text-ad-muted">No activity yet.</p>
            ) : (
              <ul aria-label="Recent activity" className="grid gap-1">
                {activity.data.slice(0, 8).map((row) => {
                  const words = phrase(row);
                  const isNew = Date.parse(row.when) > seen;
                  return (
                    <li key={row.id} aria-label={words} className="grid gap-0.5 rounded-lg px-2 py-1.5">
                      <span className="flex items-start gap-2">
                        {isNew && (
                          <span className="mt-0.5 shrink-0 rounded-full bg-ad-green-soft px-1.5 text-xs font-bold text-ad-green">New</span>
                        )}
                        <span className="min-w-0 [overflow-wrap:anywhere]">{words}</span>
                      </span>
                      <span className="text-xs text-ad-muted">
                        {(row.who_phone ? formatPhone(row.who_phone) : row.who_label) || "System"} · {ago(row.when)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

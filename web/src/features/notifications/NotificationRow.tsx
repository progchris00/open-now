"use client";

/** UI39-2: one notification: a kind icon, title, one line of body, time, unread dot. */
import { Bell, Bike, CircleUser, MessageCircle, ShoppingBag, Wallet } from "lucide-react";

import type { AppNotification } from "@/api/notifications";
import { cn } from "@/lib/cn";

const ICONS = { offers: Bike, orders: ShoppingBag, money: Wallet, support: MessageCircle, account: CircleUser } as const;

const TZ = "Asia/Manila";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));

/** "Just now", "5 min ago", "2 h ago", then the date and time. */
export function ago(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return new Date(iso).toLocaleString("en-PH", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** "Today", "Yesterday" or "Dec 12" for a group header. */
export function dayLabel(iso: string, now = Date.now()): string {
  const key = dayKey(iso);
  if (key === dayKey(new Date(now).toISOString())) return "Today";
  if (key === dayKey(new Date(now - 86_400_000).toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-PH", { timeZone: TZ, month: "short", day: "numeric" });
}

/** Rows grouped by day, newest first. */
export function byDay(rows: AppNotification[]): [string, AppNotification[]][] {
  const groups = new Map<string, AppNotification[]>();
  for (const row of rows) {
    const label = dayLabel(row.created_at);
    groups.set(label, [...(groups.get(label) ?? []), row]);
  }
  return [...groups];
}

const TINT = {
  offers: "bg-sky-100 text-sky-700",
  orders: "bg-brand-soft text-brand-strong",
  money: "bg-amber-100 text-amber-800",
  support: "bg-violet-100 text-violet-700",
  account: "bg-canvas text-muted",
} as const;

/**
 * UI40-2: Facebook-style. A big round icon with a small type badge, then
 * "**Title** body" in one paragraph and the time under it (brand colour
 * while unread). `compact` is the bell sheet's smaller row.
 */
export function RowContent({ row, compact = false }: { row: AppNotification; compact?: boolean }) {
  const group = ((row.group as keyof typeof ICONS) in ICONS ? row.group : "account") as keyof typeof ICONS;
  const Icon = ICONS[group] ?? Bell;
  const unread = !row.read_at;
  return (
    <span className="flex w-full items-center gap-3">
      <span className="relative shrink-0">
        <span className={cn("grid place-items-center rounded-full", TINT[group], compact ? "size-12" : "size-14")}>
          <Icon aria-hidden="true" className={compact ? "size-6" : "size-7"} />
        </span>
        <span aria-hidden="true" className="absolute -right-0.5 -bottom-0.5 grid size-[22px] place-items-center rounded-full bg-brand text-on-fill ring-2 ring-surface">
          <Icon className="size-3" />
        </span>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5 text-left">
        <span className={cn("text-[0.9375rem] leading-snug text-ink", compact ? "line-clamp-2" : "line-clamp-3")}>
          <strong className="font-semibold">{row.title}</strong>
          {row.body && <span className={unread ? "" : "text-muted"}> {row.body}</span>}
        </span>
        <span className={cn("text-xs", unread ? "font-semibold text-brand" : "text-muted")}>{ago(row.created_at)}</span>
      </span>
      {unread && <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-brand" />}
    </span>
  );
}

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

export function RowContent({ row, compact = false }: { row: AppNotification; compact?: boolean }) {
  const Icon = ICONS[(row.group as keyof typeof ICONS) ?? "account"] ?? Bell;
  const unread = !row.read_at;
  return (
    <span className="flex w-full items-start gap-3">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", unread ? "bg-brand-soft text-brand" : "bg-canvas text-muted")}>
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5 text-left">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate", unread ? "font-semibold" : "font-medium")}>{row.title}</span>
          <span className="shrink-0 text-xs text-muted">{ago(row.created_at)}</span>
        </span>
        {row.body && <span className={cn("text-sm text-muted", compact && "line-clamp-1")}>{row.body}</span>}
      </span>
      {unread && <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-brand" />}
    </span>
  );
}

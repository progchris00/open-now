"use client";

/**
 * UI77: the rider's Messages, an inbox like Messenger. Openow support is
 * pinned first; then a chat per order the rider carries (the server decides
 * which), newest first. Customer chats close an hour after the delivery.
 */
import Link from "next/link";

import { type RiderChatRow, useRiderChats } from "@/api/riderChats";
import { cn } from "@/lib/cn";

import { RiderPage } from "../kit/layout";

const MANILA = "Asia/Manila";

/** "now", "5m", "10:42 AM" today, "Mon" this week, else "Dec 3". */
export function shortTime(iso: string | null, now = new Date()): string {
  if (!iso) return "";
  const at = new Date(iso);
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: MANILA }).format(d);
  if (day(at) === day(now)) return new Intl.DateTimeFormat("en-PH", { timeZone: MANILA, hour: "numeric", minute: "2-digit" }).format(at);
  if (minutes < 6 * 24 * 60) return new Intl.DateTimeFormat("en-PH", { timeZone: MANILA, weekday: "short" }).format(at);
  return new Intl.DateTimeFormat("en-PH", { timeZone: MANILA, month: "short", day: "numeric" }).format(at);
}

function Avatar({ row }: { row: RiderChatRow }) {
  if (row.kind === "support") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized
      <img src="/admin/logo/openow-mark-light.png" alt="" width={52} height={52} className="size-13 shrink-0 rounded-full bg-brand-soft object-contain p-2" />
    );
  }
  return (
    <span aria-hidden="true" className="grid size-13 shrink-0 place-items-center rounded-full bg-brand-soft text-lg font-bold text-brand">
      {row.title.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Row({ row }: { row: RiderChatRow }) {
  const href = row.kind === "support" ? "/rider/support/chat" : `/rider/messages/${row.order_id}`;
  const unread = row.unread > 0;
  const preview = row.last_message ? `${row.last_from_me ? "You: " : ""}${row.last_message}` : row.kind === "support" ? "Ask Openow anything" : "No messages yet";
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-18 min-w-0 items-center gap-3 rounded-card px-2 py-2.5 transition-colors duration-150 hover:bg-canvas focus-visible:bg-canvas active:bg-brand-soft/50"
      >
        <Avatar row={row} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={cn("min-w-0 truncate text-base", unread ? "font-bold text-ink" : "font-semibold text-ink")}>{row.title}</span>
            <span className={cn("ml-auto shrink-0 text-xs", unread ? "font-bold text-brand" : "text-muted")}>{shortTime(row.last_at)}</span>
          </span>
          <span className="truncate text-xs text-muted">{row.subtitle}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className={cn("min-w-0 truncate text-sm", unread ? "font-semibold text-ink" : "text-muted")}>{preview}</span>
            {!row.open && row.kind === "order" && <span className="shrink-0 text-xs text-muted">Delivery ended</span>}
            {unread && <span className="sr-only">, {row.unread} unread</span>}
            {unread && (
              <span aria-hidden="true" className="ml-auto grid min-w-6 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-xs leading-6 font-bold text-on-fill">
                {row.unread > 9 ? "9+" : row.unread}
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function RiderInbox() {
  const chats = useRiderChats();
  const rows = chats.data ?? [];
  const customers = rows.filter((row) => row.kind === "order");
  return (
    // UI83: the shared rider frame; the list sits on a card.
    <RiderPage className="gap-3">
      <section aria-labelledby="inbox-title" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
        <h1 id="inbox-title" className="text-2xl font-bold">
          Messages
        </h1>
        {chats.isPending ? (
          <p className="text-muted">Loading your messages…</p>
        ) : chats.isError ? (
          <p role="alert" className="rounded-control bg-canvas p-3 text-muted">
            Messages could not be loaded. They try again in a few seconds.
          </p>
        ) : (
          <>
            <ul aria-label="Conversations" className="m-stagger grid min-w-0 divide-y divide-line overflow-hidden rounded-card bg-surface p-1">
              {rows.map((row) => (
                <Row key={row.kind === "support" ? "support" : row.order_id} row={row} />
              ))}
            </ul>
            {customers.length === 0 && (
              <p className="text-sm text-muted">Chats with customers appear here while you carry their order, and close an hour after delivery.</p>
            )}
          </>
        )}
      </section>
    </RiderPage>
  );
}

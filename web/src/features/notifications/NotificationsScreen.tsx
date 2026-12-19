"use client";

/**
 * N1: every notification, newest first; opening one marks it read.
 * UI39-2: All / Unread and a type filter (on the server), grouped by day.
 */
import Link from "next/link";
import { useState } from "react";

import { type NotificationGroup, useNotifications, useReadAll, useReadNotification } from "@/api/notifications";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { byDay, RowContent } from "./NotificationRow";

const TYPES: [NotificationGroup | "", string][] = [
  ["", "All types"],
  ["offers", "Offers"],
  ["orders", "Orders"],
  ["money", "Money"],
  ["account", "Account"],
  ["support", "Support"],
];

export function NotificationsScreen() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [group, setGroup] = useState<NotificationGroup | "">("");
  const list = useNotifications({ ...(unreadOnly ? { unread: true } : {}), ...(group ? { group } : {}) });
  const read = useReadNotification();
  const readAll = useReadAll();
  const rows = list.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <section aria-labelledby="notifications-heading" className="mx-auto grid w-full max-w-2xl gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 id="notifications-heading" className="text-2xl font-bold">
          Notifications
        </h1>
        <Button variant="secondary" size="sm" disabled={!rows.some((row) => !row.read_at) || readAll.isPending} onClick={() => readAll.mutate()}>
          Mark all read
        </Button>
      </div>

      <div className="grid gap-3">
        <div role="tablist" aria-label="Show" className="flex gap-1 justify-self-start rounded-full bg-surface p-1 ring-1 ring-line">
          {[
            [false, "All"],
            [true, "Unread"],
          ].map(([value, label]) => (
            <button
              key={String(label)}
              type="button"
              role="tab"
              aria-selected={unreadOnly === value}
              onClick={() => setUnreadOnly(value as boolean)}
              className={cn("min-h-9 rounded-full px-4 text-sm font-semibold text-muted", unreadOnly === value && "bg-brand text-on-fill")}
            >
              {label}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Type" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {TYPES.map(([value, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={group === value}
              onClick={() => setGroup(value)}
              className={cn(
                "min-h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap",
                group === value ? "border-brand bg-brand-soft text-brand-strong" : "border-line bg-surface text-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {list.isPending && <LoadingState />}
      {list.isError && (
        <ErrorState message="Notifications could not be loaded." onRetry={() => void list.refetch()} />
      )}
      {list.data && rows.length === 0 && (
        <EmptyState title={unreadOnly || group ? "Nothing matches these filters." : "No notifications yet."} />
      )}
      {byDay(rows).map(([day, items]) => (
        <section key={day} aria-label={day} className="grid gap-1">
          <h2 className="px-1 text-xs font-semibold text-muted">{day}</h2>
          <ul className="grid divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {items.map((row) => {
              const className = cn("flex w-full px-4 py-3 hover:bg-canvas", !row.read_at && "bg-brand-soft/30");
              const open = () => !row.read_at && read.mutate(row.id);
              return (
                <li key={row.id} aria-label={row.read_at ? row.title : `Unread: ${row.title}`}>
                  {row.link ? (
                    <Link href={row.link} className={className} onClick={open}>
                      <RowContent row={row} />
                    </Link>
                  ) : (
                    <button type="button" className={className} onClick={open}>
                      <RowContent row={row} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {list.hasNextPage && (
        <Button
          variant="secondary"
          className="justify-self-center"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Show older
        </Button>
      )}
    </section>
  );
}

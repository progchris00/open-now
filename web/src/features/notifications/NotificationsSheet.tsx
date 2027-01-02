"use client";

/**
 * UI39-2: the bell opens this sheet (a bottom sheet on phones, a centred
 * modal from md up): the latest 8, All / Unread, Mark all as read, and See
 * all notifications. Tapping a row marks it read, closes, and opens its link.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";

import { useMe } from "@/api/auth";
import { useNotifications, useReadAll, useReadNotification } from "@/api/notifications";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

import { byDay, RowContent } from "./NotificationRow";

const PEEK = 8;

export function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const me = useMe();
  // Riders stay inside the rider app; everyone else has the shared page.
  const seeAll = me.data?.role === "rider" ? "/rider/notifications" : "/notifications";
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useNotifications(unreadOnly ? { unread: true } : {});
  const read = useReadNotification();
  const readAll = useReadAll();
  const rows = (list.data?.pages.flatMap((page) => page.results) ?? []).slice(0, PEEK);
  const anyUnread = rows.some((row) => !row.read_at);

  const open = (row: (typeof rows)[number]) => {
    if (!row.read_at) read.mutate(row.id);
    onClose();
    if (row.link) router.push(row.link);
  };

  return createPortal(
    <Dialog title="Notifications" onClose={onClose} className="grid max-h-[85vh] gap-0 p-0 pt-5 md:max-w-md [&>h2]:pl-5">
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-2 px-5">
          <div role="tablist" aria-label="Show" className="flex gap-1 rounded-full bg-canvas p-1">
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
                className={cn("min-h-9 rounded-full px-4 text-sm font-semibold text-muted", unreadOnly === value && "bg-surface text-ink shadow-raised")}
              >
                {label}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" disabled={!anyUnread || readAll.isPending} onClick={() => readAll.mutate()}>
            Mark all as read
          </Button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto px-2" role="tabpanel">
          {list.isPending ? (
            <p className="px-3 py-8 text-center text-sm text-muted">Loading…</p>
          ) : list.isError ? (
            <p className="px-3 py-8 text-center text-sm text-muted">Notifications could not be loaded. You may be offline.</p>
          ) : rows.length === 0 ? (
            <div className="grid justify-items-center gap-1 px-3 py-10 text-center">
              <p className="font-semibold">You&apos;re all caught up</p>
              <p className="text-sm text-muted">New notifications show here.</p>
            </div>
          ) : (
            byDay(rows).map(([day, items]) => (
              <section key={day} aria-label={day} className="grid">
                <h3 className="px-3 pt-2 pb-1 text-xs font-semibold text-muted">{day}</h3>
                <ul className="grid">
                  {items.map((row) => (
                    <li key={row.id} aria-label={row.read_at ? row.title : `Unread: ${row.title}`}>
                      <button type="button" onClick={() => open(row)} className="w-full rounded-control px-3 py-2.5 hover:bg-canvas">
                        <RowContent row={row} compact />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <div className="border-t border-line p-3">
          <Link href={seeAll} onClick={onClose} className="flex min-h-11 items-center justify-center rounded-control font-semibold text-brand hover:bg-canvas">
            See all notifications
          </Link>
        </div>
      </div>
    </Dialog>,
    document.body,
  );
}

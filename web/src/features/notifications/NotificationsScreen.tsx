"use client";

/**
 * N1: every notification, newest first; opening one marks it read.
 * UI39-2: All / Unread and a type filter (on the server).
 * UI40-2: Facebook-style: one card, a ⋯ page menu, New and Earlier
 * sections, a ⋯ menu per row (read / unread / remove with 5-second Undo).
 */
import { Bell, Check, Circle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  type AppNotification,
  type NotificationGroup,
  useNotifications,
  useReadAll,
  useReadNotification,
  useRemoveNotification,
  useUnreadNotification,
} from "@/api/notifications";
import { MenuButton } from "@/components/ui/menu";
import { ErrorState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

import { byDay, RowContent } from "./NotificationRow";

const UNDO_MS = 5_000;
const DAY_MS = 86_400_000;
const TYPES: [NotificationGroup | "", string][] = [
  ["", "All types"],
  ["offers", "Offers"],
  ["orders", "Orders"],
  ["money", "Money"],
  ["account", "Account"],
  ["support", "Support"],
];

function Skeleton() {
  return (
    <ul aria-hidden="true" className="grid gap-1 px-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <li key={i} className="flex items-center gap-3 p-2">
          <span className="size-14 shrink-0 animate-pulse rounded-full bg-canvas" />
          <span className="grid flex-1 gap-2">
            <span className="h-3.5 w-4/5 animate-pulse rounded bg-canvas" />
            <span className="h-3 w-1/4 animate-pulse rounded bg-canvas" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function NotificationsScreen() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [group, setGroup] = useState<NotificationGroup | "">("");
  const list = useNotifications({ ...(unreadOnly ? { unread: true } : {}), ...(group ? { group } : {}) });
  const read = useReadNotification();
  const unread = useUnreadNotification();
  const readAll = useReadAll();
  const remove = useRemoveNotification();
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingRef = useRef<number | null>(null);

  const send = (id: number) => {
    remove.mutate(id, {
      onError: () =>
        setHidden((was) => {
          const next = new Set(was);
          next.delete(id);
          return next;
        }),
    });
  };
  // Leaving the page doesn't lose a removal still waiting for Undo.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (pendingRef.current !== null) send(pendingRef.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const startRemove = (id: number) => {
    // A second removal sends the first at once.
    if (pendingRef.current !== null) {
      clearTimeout(timer.current);
      send(pendingRef.current);
    }
    setHidden((was) => new Set(was).add(id));
    setPending(id);
    pendingRef.current = id;
    timer.current = setTimeout(() => {
      pendingRef.current = null;
      setPending(null);
      send(id);
    }, UNDO_MS);
  };
  const undo = () => {
    clearTimeout(timer.current);
    const id = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (id !== null)
      setHidden((was) => {
        const next = new Set(was);
        next.delete(id);
        return next;
      });
  };

  const rows = (list.data?.pages.flatMap((page) => page.results) ?? []).filter((row) => !hidden.has(row.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const now = Date.now();
  const fresh = rows.filter((row) => !row.read_at && now - new Date(row.created_at).getTime() < DAY_MS);
  const earlier = rows.filter((row) => !fresh.includes(row));
  const filtered = unreadOnly || Boolean(group);

  const row = (item: AppNotification) => {
    const isUnread = !item.read_at;
    const open = () => isUnread && read.mutate(item.id);
    const className = cn("flex min-w-0 flex-1 rounded-control p-2 text-left hover:bg-canvas", isUnread && "bg-brand-soft/40 hover:bg-brand-soft/60");
    return (
      <li key={item.id} aria-label={isUnread ? `Unread: ${item.title}` : item.title} className="group flex items-center gap-1">
        {item.link ? (
          <Link href={item.link} className={className} onClick={open}>
            <RowContent row={item} />
          </Link>
        ) : (
          <button type="button" className={className} onClick={open}>
            <RowContent row={item} />
          </button>
        )}
        <MenuButton
          label={`Options for: ${item.title}`}
          className="md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 md:aria-expanded:opacity-100"
          items={[
            isUnread
              ? { label: "Mark as read", icon: <Check aria-hidden="true" className="size-4" />, onSelect: () => read.mutate(item.id) }
              : { label: "Mark as unread", icon: <Circle aria-hidden="true" className="size-4" />, onSelect: () => unread.mutate(item.id) },
            { label: "Remove this notification", icon: <Trash2 aria-hidden="true" className="size-4" />, onSelect: () => startRemove(item.id), danger: true },
          ]}
        />
      </li>
    );
  };

  const section = (title: string, items: AppNotification[], days = false) =>
    items.length > 0 && (
      <section aria-label={title} className="grid gap-1">
        <h2 className="px-4 pt-2 text-[1.0625rem] font-bold">{title}</h2>
        {days ? (
          byDay(items).map(([day, dayItems], index) => (
            <div key={day} className="grid gap-0.5">
              <h3 className={cn("px-4 text-xs font-semibold text-muted", index > 0 && "pt-2")}>{day}</h3>
              <ul className="grid gap-0.5 px-2">{dayItems.map(row)}</ul>
            </div>
          ))
        ) : (
          <ul className="grid gap-0.5 px-2">{items.map(row)}</ul>
        )}
      </section>
    );

  return (
    <section
      aria-labelledby="notifications-heading"
      className="mx-auto grid w-full max-w-[680px] grid-cols-[minmax(0,1fr)] content-start gap-3 bg-surface py-3 max-md:-mx-4 max-md:w-auto md:rounded-card md:border md:border-line md:shadow-raised"
    >
      <div className="flex items-center justify-between gap-2 px-4">
        <h1 id="notifications-heading" className="text-2xl font-bold">
          Notifications
        </h1>
        <MenuButton
          label="Notification options"
          items={[{ label: "Mark all as read", icon: <Check aria-hidden="true" className="size-4" />, onSelect: () => readAll.mutate() }]}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
        <div role="tablist" aria-label="Show" className="flex gap-2 px-4">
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
              className={cn(
                "min-h-9 rounded-full px-4 text-[0.9375rem] font-semibold",
                unreadOnly === value ? "bg-brand-soft text-brand-strong" : "text-ink hover:bg-canvas",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative">
          <div role="radiogroup" aria-label="Type" className="flex gap-2 overflow-x-auto px-4 pr-10 pb-1">
            {TYPES.map(([value, label]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={group === value}
                onClick={() => setGroup(value)}
                className={cn(
                  "min-h-8 shrink-0 rounded-full border px-3 text-sm font-semibold whitespace-nowrap",
                  group === value ? "border-brand bg-brand text-on-fill" : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-surface" />
        </div>
      </div>

      {list.isPending && <Skeleton />}
      {list.isError && <ErrorState message="Notifications could not be loaded." onRetry={() => void list.refetch()} />}
      {list.data && rows.length === 0 && (
        <div className="grid justify-items-center gap-2 px-6 py-12 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-brand-soft text-brand">
            <Bell aria-hidden="true" className="size-8" />
          </span>
          <p className="text-lg font-bold">{filtered ? "Nothing here" : "You're all caught up"}</p>
          <p className="max-w-xs text-sm text-muted">
            {filtered ? "No notifications match this filter." : "We'll let you know when something new happens."}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(false);
                setGroup("");
              }}
              className="mt-1 min-h-10 rounded-full bg-canvas px-4 text-sm font-semibold text-brand"
            >
              Show all
            </button>
          )}
        </div>
      )}
      {section("New", fresh)}
      {section("Earlier", earlier, true)}

      {list.hasNextPage && (
        <div className="px-4">
          <button
            type="button"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
            className="min-h-11 w-full rounded-control bg-canvas text-[0.9375rem] font-semibold text-ink hover:bg-line/60 disabled:opacity-60"
          >
            See previous notifications
          </button>
        </div>
      )}

      {pending !== null && (
        <div
          role="status"
          className="fixed inset-x-3 bottom-[calc(7rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-control bg-ink px-4 py-3 text-sm text-surface shadow-overlay xl:bottom-6"
        >
          <span>Notification removed</span>
          <button type="button" onClick={undo} className="min-h-9 rounded px-2 font-bold text-brand-soft underline-offset-2 hover:underline">
            Undo
          </button>
        </div>
      )}
      {remove.isError && (
        <p role="alert" className="px-4 text-sm text-danger">
          Couldn&apos;t remove. Try again.
        </p>
      )}
    </section>
  );
}

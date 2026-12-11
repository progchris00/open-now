"use client";

/** N1: every notification, newest first; opening one marks it read. */
import Link from "next/link";

import { useNotifications, useReadAll, useReadNotification } from "@/api/notifications";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/cn";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  });

export function NotificationsScreen() {
  const list = useNotifications();
  const read = useReadNotification();
  const readAll = useReadAll();
  const rows = list.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <section aria-labelledby="notifications-heading" className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 id="notifications-heading" className="text-2xl font-bold">
          Notifications
        </h1>
        {rows.some((row) => !row.read_at) && (
          <Button variant="secondary" size="sm" onClick={() => readAll.mutate()}>
            Mark all read
          </Button>
        )}
      </div>
      {list.isPending && <LoadingState />}
      {list.isError && (
        <ErrorState message="Notifications could not be loaded." onRetry={() => void list.refetch()} />
      )}
      {list.data && rows.length === 0 && <EmptyState title="No notifications yet." />}
      <ul className="grid gap-2">
        {rows.map((row) => {
          const content = (
            <>
              <span className="flex items-center justify-between gap-2">
                <span className="font-bold">{row.title}</span>
                <span className="text-sm text-muted">{when(row.created_at)}</span>
              </span>
              {row.body && <span className="text-sm">{row.body}</span>}
            </>
          );
          const className = cn(
            "grid gap-1 rounded-card border border-line p-3",
            row.read_at ? "bg-surface" : "border-brand bg-brand/5",
          );
          const open = () => !row.read_at && read.mutate(row.id);
          return (
            <li key={row.id} aria-label={row.read_at ? row.title : `Unread: ${row.title}`}>
              {row.link ? (
                <Link href={row.link} className={className} onClick={open}>
                  {content}
                </Link>
              ) : (
                <button type="button" className={cn(className, "w-full text-left")} onClick={open}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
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

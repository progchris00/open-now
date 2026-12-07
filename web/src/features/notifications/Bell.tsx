"use client";

/** N1: the bell with the unread count, in every shell for signed-in people. */
import Link from "next/link";

import { useMe } from "@/api/auth";
import { useUnreadCount } from "@/api/notifications";

export function Bell() {
  const me = useMe();
  const unread = useUnreadCount(Boolean(me.data));
  if (!me.data) return null;
  const count = unread.data?.unread ?? 0;
  return (
    <Link
      href="/notifications"
      aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
      className="relative grid size-10 shrink-0 place-items-center rounded-control hover:bg-canvas"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-ink stroke-2">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-xs font-bold text-on-fill">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

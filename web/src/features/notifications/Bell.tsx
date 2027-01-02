"use client";

/** N1: the bell with the unread count. UI39-2: it opens the notifications sheet. */
import { useCallback, useRef, useState } from "react";

import { useMe } from "@/api/auth";
import { useUnreadCount } from "@/api/notifications";

import { NotificationsSheet } from "./NotificationsSheet";

export function Bell() {
  const me = useMe();
  const unread = useUnreadCount(Boolean(me.data));
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);
  if (!me.data) return null;
  const count = unread.data?.unread ?? 0;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        onClick={() => setOpen(true)}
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
      </button>
      {open && <NotificationsSheet onClose={close} />}
    </>
  );
}

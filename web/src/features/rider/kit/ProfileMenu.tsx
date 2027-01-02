"use client";

/**
 * UI87-7: the header avatar opens the rider's account menu: who is signed in
 * (name and mobile), Me, and Sign out. The first item gets focus, arrow keys
 * move, Escape or a click outside closes it and focus returns to the avatar.
 */
import { CircleUserRound, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { useMe, useSignOut } from "@/api/auth";
import { formatTo } from "@/features/auth/EntryFrame";

import { RiderAvatar } from "./RiderAvatar";

const item =
  "flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left font-semibold text-ink hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand";

export function ProfileMenu({ name, hasSelfie }: { name: string; hasSelfie: boolean }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const me = useMe();
  const signOut = useSignOut();
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const onKey = (event: KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (index: number) => {
      event.preventDefault();
      items[(index + items.length) % items.length]?.focus();
    };
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(items.length - 1);
    else if (event.key === "Tab") setOpen(false);
  };

  return (
    <div className="relative ml-1">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((was) => !was)}
        className="grid size-10 place-items-center rounded-full bg-brand text-sm font-bold text-on-fill ring-offset-2 ring-offset-surface hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-expanded:ring-2 aria-expanded:ring-brand pointer-coarse:size-11"
      >
        {name || hasSelfie ? (
          <RiderAvatar name={name} hasSelfie={hasSelfie} className="size-full" />
        ) : (
          <CircleUserRound aria-hidden="true" className="size-5" />
        )}
        <span className="sr-only">{name ? `Your account (${name})` : "Your account"}</span>
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label="Your account"
          onKeyDown={onKey}
          className="m-pop absolute top-full right-0 z-40 mt-2 grid w-64 gap-1 rounded-card border border-line bg-surface p-2 shadow-float"
        >
          <div className="flex items-center gap-3 border-b border-line px-2 pt-1 pb-3">
            <RiderAvatar name={name} hasSelfie={hasSelfie} className="size-10 bg-brand text-sm font-bold text-on-fill" />
            <div className="grid min-w-0">
              <p className="truncate font-bold">{name || "Rider"}</p>
              {me.data?.mobile && <p className="r-num truncate text-sm text-muted">{formatTo(me.data.mobile)}</p>}
            </div>
          </div>
          <Link href="/rider/me" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className={item}>
            <CircleUserRound aria-hidden="true" className="size-5 text-muted" />
            Me
          </Link>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            disabled={signOut.isPending}
            onClick={() => signOut.mutate(undefined, { onSettled: () => router.replace("/sign-in") })}
            className={item}
          >
            <LogOut aria-hidden="true" className="size-5 text-muted" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

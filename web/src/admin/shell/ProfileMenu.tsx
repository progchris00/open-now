"use client";

/**
 * UI7-1 The profile circle (top right) and its menu: who is signed in, the
 * theme (Light / Dark / System), Profile, Security, Settings and Log out.
 * Esc or a click outside closes it and focus goes back to the circle.
 */
import { LogOut, Monitor, Moon, ShieldCheck, Settings, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useMe, useSignOut } from "@/api/auth";
import { cn } from "@/lib/cn";

import { type ThemeMode, useAdminTheme } from "../AdminRoot";
import { formatPhone } from "../ui/phone";

/** The first letter of the name, else the first digit of the mobile number. */
export function initialOf(who: { name?: string | null; mobile?: string | null } | null | undefined): string {
  const name = who?.name?.trim();
  if (name) return name[0].toUpperCase();
  const digit = who?.mobile?.replace(/^\+63/, "").match(/\d/)?.[0];
  return digit ?? "?";
}

const MODES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: "light", label: "Light", icon: Sun },
  { mode: "dark", label: "Dark", icon: Moon },
  { mode: "system", label: "System", icon: Monitor },
];

const LINKS = [
  { href: "/admin/profile", label: "Profile", icon: UserRound },
  { href: "/admin/security", label: "Security", icon: ShieldCheck },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function ProfileMenu() {
  const me = useMe();
  const router = useRouter();
  const signOut = useSignOut();
  const { mode, setMode } = useAdminTheme();
  const [open, setOpen] = useState(false);
  const circle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const who = me.data;
  const name = who?.name || formatPhone(who?.mobile);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) circle.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        circle.current?.focus();
      }
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !circle.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={circle}
        type="button"
        aria-label={`Profile menu for ${name}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        className="grid size-9 place-content-center rounded-full bg-ad-green-soft font-[family-name:var(--font-admin-heading)] font-semibold text-ad-green hover:ring-2 hover:ring-ad-green/30"
      >
        {initialOf(who)}
      </button>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Profile menu"
          className="fixed inset-x-2 bottom-2 z-50 grid gap-1 rounded-xl border border-ad-line bg-ad-surface p-2 shadow-lg sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:bottom-auto sm:w-72"
        >
          <div className="flex items-center gap-3 px-2 py-2">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-content-center rounded-full bg-ad-green-soft font-semibold text-ad-green">
              {initialOf(who)}
            </span>
            <span className="grid min-w-0">
              <span className="truncate font-semibold">{who?.name || "Admin"}</span>
              <span className="ad-num truncate text-sm text-ad-muted">{formatPhone(who?.mobile)}</span>
            </span>
          </div>
          <div role="radiogroup" aria-label="Theme" className="mx-2 mb-1 grid grid-cols-3 gap-1 rounded-lg bg-ad-raised p-1">
            {MODES.map(({ mode: value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  "flex min-h-8 items-center justify-center gap-1.5 rounded-md text-sm text-ad-muted",
                  mode === value && "bg-ad-surface font-semibold text-ad-ink shadow-sm",
                )}
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
          <div className="grid border-t border-ad-line pt-1">
            {LINKS.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => close(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-lg px-2 hover:bg-ad-raised"
              >
                <Icon aria-hidden="true" className="size-4 text-ad-muted" />
                {label}
              </Link>
            ))}
          </div>
          <div className="border-t border-ad-line pt-1">
            <button
              type="button"
              onClick={() => signOut.mutate(undefined, { onSuccess: () => router.push("/admin/login") })}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-ad-red hover:bg-ad-red-soft"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

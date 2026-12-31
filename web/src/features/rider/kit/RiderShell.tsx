"use client";

/**
 * UI41 "Road-ready" rider shell.
 *
 * Phone (< 1024 px): a status strip on top (online or offline, area, theme,
 * bell), the page, and a 4-place tab bar at the bottom. Desktop: a rail on
 * the left (icons only from 1024, with labels from 1280) and the page beside
 * it; pages put their summary column inside <main>, so it stays wide.
 * Also marks <html data-app="rider"> so sheets in portals share the look.
 */
import { Bike, CircleUserRound, MessageCircle, ReceiptText, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { useMe } from "@/api/auth";
import { useRiderMe, useRiderTask } from "@/api/rider";
import { useRiderChatsUnread } from "@/api/riderChats";
import { riderFontClass } from "@/app/rider/fonts";
import { Bell } from "@/features/notifications/Bell";
import { isCurrent, NAV } from "@/features/shell/nav";
import { cn } from "@/lib/cn";

import { OfferTakeover } from "./OfferTakeover";
import { applyTheme } from "./theme";
import { ThemeToggle } from "./ThemeToggle";

export const RIDER_ICONS: Record<string, typeof Bike> = {
  "/rider": Bike,
  "/rider/orders": ReceiptText,
  "/rider/wallet": Wallet,
  "/rider/messages": MessageCircle,
  "/rider/me": CircleUserRound,
};

function usePlaces() {
  const pathname = usePathname();
  const task = useRiderTask();
  const busy = Boolean(task.data?.order);
  // UI77: Openow support and customer chats together.
  const unread = useRiderChatsUnread();
  return NAV.rider.map((item) => {
    const messages = item.href === "/rider/messages";
    return {
      ...item,
      Icon: RIDER_ICONS[item.href] ?? Bike,
      current: isCurrent(item, pathname, "rider"),
      dot: (item.href === "/rider" && busy) || (messages && unread > 0),
      // UI73: what the dot means, for screen readers.
      dotLabel: messages ? `${item.label}, ${unread} unread` : `${item.label}, delivery in progress`,
    };
  });
}

/** UI73: the rider's initials on the right of the header, to Me. */
function ProfileIcon({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <Link
      href="/rider/me"
      className="ml-1 grid size-10 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-on-fill hover:bg-brand-strong"
    >
      <span aria-hidden="true">{initials || <CircleUserRound className="size-5" />}</span>
      <span className="sr-only">{name ? `Your profile (${name})` : "Your profile"}</span>
    </Link>
  );
}

function StatusStrip({ header, guest = false }: { header?: ReactNode; guest?: boolean }) {
  const me = useRiderMe();
  const rider = me.data;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
      <div className="flex min-h-16 items-center gap-2 px-4 lg:px-8">
        <Link href="/rider" aria-label="Openow home" className={cn("shrink-0 rounded-full", !guest && "lg:hidden")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-mark-light.png" alt="Openow" width={36} height={36} className="size-9 night:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-mark-dark.png" alt="" width={36} height={36} className="hidden size-9 night:block" />
        </Link>
        <div role="status" aria-label="Your status" className="flex min-w-0 items-center gap-2.5 pl-1">
          {rider && (
            <>
              <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", rider.online ? "bg-brand ring-4 ring-brand/20" : "bg-field")} />
              <span className="text-[0.9375rem] font-bold">{rider.online ? "Online" : "Offline"}</span>
              {rider.area_name && <span className="truncate text-sm text-muted">{rider.area_name}</span>}
            </>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {!guest && header}
          <ThemeToggle />
          {!guest && <Bell />}
          {/* UI73: the rider's profile on the right; customer service lives in Messages. */}
          {!guest && <ProfileIcon name={rider?.name ?? ""} />}
        </div>
      </div>
    </header>
  );
}

function Rail() {
  const places = usePlaces();
  const item = "relative flex min-h-12 items-center gap-3 rounded-full px-3 text-[0.9375rem] font-semibold lg:max-xl:justify-center xl:px-4";
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-line bg-surface px-3 py-5 lg:flex xl:px-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
      <img src="/admin/logo/openow-mark-light.png" alt="" width={40} height={40} className="size-10 self-center night:hidden xl:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
      <img src="/admin/logo/openow-mark-dark.png" alt="" width={40} height={40} className="hidden size-10 self-center night:block xl:hidden night:xl:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
      <img src="/admin/logo/openow-logo-light.png" alt="" width={111} height={24} className="hidden h-6 w-auto self-start pl-4 xl:block night:xl:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
      <img src="/admin/logo/openow-logo-dark.png" alt="" width={111} height={24} className="hidden h-6 w-auto self-start pl-4 night:xl:block" />
      <nav aria-label="Main" className="grid gap-1">
        {places.map(({ href, label, Icon, current, dot, dotLabel }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            aria-label={dot ? dotLabel : undefined}
            title={label}
            className={cn(item, current ? "bg-brand text-on-fill" : "text-muted hover:bg-canvas hover:text-ink")}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="lg:max-xl:sr-only">{label}</span>
            {dot && <span aria-hidden="true" className="absolute top-2.5 left-7 size-2 rounded-full bg-sodium ring-2 ring-surface" />}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

function TabBar() {
  const places = usePlaces();
  return (
    <nav
      aria-label="Main (phone)"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-xl grid-cols-5 px-1">
        {places.map(({ href, label, Icon, current, dot, dotLabel }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            aria-label={dot ? dotLabel : undefined}
            className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-xs", current ? "font-bold text-ink" : "font-semibold text-muted")}
          >
            <span className={cn("relative grid h-8 w-14 place-items-center rounded-full", current && "bg-brand text-on-fill")}>
              <Icon aria-hidden="true" className="size-[1.375rem]" strokeWidth={current ? 2.4 : 2} />
              {dot && <span aria-hidden="true" className="absolute top-0.5 right-3 size-2.5 rounded-full bg-sodium ring-2 ring-surface" />}
            </span>
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function RiderShell({ header, children }: { header?: ReactNode; children: ReactNode }) {
  // UI71: signed out: no sidebar, tab bar, bell or offers; just the logo and the page.
  const me = useMe();
  // Hide the chrome until we know who is signed in, so a refresh never flashes it.
  // A failed check (bad signal) keeps it, so a signed-in rider is never stranded.
  const guest = me.isPending || me.data === null;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.app = "rider";
    applyTheme();
    return () => {
      delete root.dataset.app;
      delete root.dataset.riderTheme;
    };
  }, []);
  return (
    <div
      data-app="rider"
      data-guest={guest ? "" : undefined}
      className={cn(
        riderFontClass,
        "min-h-dvh bg-canvas text-ink",
        !guest && "lg:grid lg:grid-cols-[5rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]",
      )}
    >
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      {!guest && <Rail />}
      <div className="min-w-0">
        <StatusStrip header={header} guest={guest} />
        <main
          id="content"
          className={cn(
            "w-full px-4",
            guest ? "py-6 lg:px-8" : "pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] has-[[data-dock]]:pb-[calc(12rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-6 lg:pb-10 lg:has-[[data-dock]]:pb-10",
          )}
        >
          {children}
        </main>
      </div>
      {!guest && <TabBar />}
      {!guest && <OfferTakeover />}
    </div>
  );
}

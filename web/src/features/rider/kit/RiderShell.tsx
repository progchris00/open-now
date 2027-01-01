"use client";

/**
 * UI41 "Road-ready" rider shell, redesigned in UI84-2: a dark rail on
 * desktop, a floating pill nav on phones (the active pill slides between
 * tabs with a view transition) and today's earnings in the header.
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
import { type ReactNode, useEffect, ViewTransition } from "react";

import { useMe } from "@/api/auth";
import { useRiderEarnings, useRiderMe, useRiderTask } from "@/api/rider";
import { useRiderChatsUnread } from "@/api/riderChats";
import { Bell } from "@/features/notifications/Bell";
import { isCurrent, NAV } from "@/features/shell/nav";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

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

/** UI84-2: today's earnings at a glance, to Wallet (from a small phone up). */
function TodayChip() {
  const earnings = useRiderEarnings();
  const fees = earnings.data?.today.fees;
  if (!fees) return null;
  return (
    <Link
      href="/rider/wallet"
      className="m-press mr-1 hidden min-h-10 items-center gap-1.5 rounded-full bg-surface px-3.5 text-sm font-semibold shadow-raised ring-1 ring-line hover:ring-brand sm:inline-flex"
    >
      <span className="text-muted">Today</span>
      <span className="r-num font-extrabold text-brand-strong night:text-brand">{formatPeso(fees)}</span>
      <span className="sr-only">, open Wallet</span>
    </Link>
  );
}

function StatusStrip({ header, guest = false }: { header?: ReactNode; guest?: boolean }) {
  const me = useRiderMe();
  const rider = me.data;
  return (
    <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md">
      <div className="flex min-h-16 items-center gap-2 px-4 lg:px-8">
        <Link href="/rider" aria-label="Openow home" className={cn("shrink-0 rounded-full", !guest && "lg:hidden")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-mark-light.png" alt="Openow" width={36} height={36} className="size-9 night:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-mark-dark.png" alt="" width={36} height={36} className="hidden size-9 night:block" />
        </Link>
        <div role="status" aria-label="Your status" className="flex min-w-0 items-center gap-2.5 pl-1">
          {rider && (
            <span
              className={cn(
                "inline-flex min-h-9 min-w-0 items-center gap-2 rounded-full pr-3.5 pl-3 ring-1",
                rider.online ? "bg-brand-soft ring-brand/25" : "bg-surface ring-line",
              )}
            >
              <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", rider.online ? "bg-brand" : "bg-field")} />
              <span className="text-[0.9375rem] font-bold">{rider.online ? "Online" : "Offline"}</span>
              {rider.area_name && <span className="truncate text-sm text-muted">{rider.area_name}</span>}
            </span>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {!guest && header}
          {!guest && <TodayChip />}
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
  const item =
    "relative flex min-h-12 items-center gap-3 rounded-full px-3 text-[0.9375rem] font-semibold transition-colors duration-150 lg:max-xl:justify-center xl:px-4";
  return (
    // UI84-2: the dark anchor in day and night (white on #0b2a1d 14.8:1; mint 8.9:1).
    <aside
      data-rail="dark"
      className="sticky top-0 hidden h-dvh flex-col gap-8 bg-[#0b2a1d] px-3 py-6 text-white lg:flex xl:px-4"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
      <img src="/admin/logo/openow-mark-dark.png" alt="" width={40} height={40} className="size-10 self-center xl:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
      <img src="/admin/logo/openow-logo-dark.png" alt="" width={111} height={24} className="hidden h-6 w-auto self-start pl-4 xl:block" />
      <nav aria-label="Main" className="grid gap-1">
        {places.map(({ href, label, Icon, current, dot, dotLabel }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            aria-label={dot ? dotLabel : undefined}
            title={label}
            className={cn(item, current ? "text-white" : "text-[#a9cdb9] hover:bg-white/5 hover:text-white")}
          >
            {current && (
              <ViewTransition name="rider-rail-pill" share="tab-pill">
                <span aria-hidden="true" className="absolute inset-0 rounded-full bg-white/12 ring-1 ring-white/10" />
              </ViewTransition>
            )}
            <Icon aria-hidden="true" className={cn("relative size-5 shrink-0", current && "text-[#8ee0b6]")} />
            <span className="relative lg:max-xl:sr-only">{label}</span>
            {dot && <span aria-hidden="true" className="absolute top-2.5 left-7 size-2 rounded-full bg-sodium ring-2 ring-[#0b2a1d]" />}
          </Link>
        ))}
      </nav>
    </aside>
  );
}

function TabBar() {
  const places = usePlaces();
  return (
    // UI84-2: a floating pill above the safe area; the active pill slides between tabs.
    <nav
      aria-label="Main (phone)"
      data-floating=""
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-lg rounded-[1.75rem] bg-surface shadow-float night:shadow-none night:ring-1 night:ring-line lg:hidden"
    >
      <div className="grid grid-cols-5 p-1.5">
        {places.map(({ href, label, Icon, current, dot, dotLabel }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            aria-label={dot ? dotLabel : undefined}
            className={cn(
              "relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[1.375rem] text-[0.75rem]",
              current ? "font-bold text-on-fill" : "font-semibold text-muted active:bg-canvas",
            )}
          >
            {current && (
              <ViewTransition name="rider-tab-pill" share="tab-pill">
                <span aria-hidden="true" className="absolute inset-0 rounded-[1.375rem] bg-brand" />
              </ViewTransition>
            )}
            <span className="relative grid place-items-center">
              <Icon aria-hidden="true" className="size-[1.375rem]" strokeWidth={current ? 2.4 : 2} />
              {dot && (
                <span
                  aria-hidden="true"
                  className={cn("absolute -top-0.5 -right-1.5 size-2.5 rounded-full bg-sodium ring-2", current ? "ring-brand" : "ring-surface")}
                />
              )}
            </span>
            <span className="relative">{label}</span>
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
            guest ? "py-6 lg:px-8" : "pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] has-[[data-dock]]:pb-[calc(13rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-6 lg:pb-10 lg:has-[[data-dock]]:pb-10",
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

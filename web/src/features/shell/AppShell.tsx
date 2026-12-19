"use client";

/**
 * The layout shell for every role (S1-06.2).
 *
 * Phone: one column, bottom navigation. Desktop (xl, 1280 px+): customers get
 * top navigation; merchants, riders and admins get side navigation with the
 * page beside it, never a stretched phone screen. Admin pages use their own frame (src/admin/shell). Layout follows the
 * openow-sample-layout skeletons; the look comes from the design tokens.
 */
import { Bike, House, MessageCircle, ReceiptText, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { adminFontClass } from "@/app/admin/fonts";
import { PhClock } from "@/components/clock/PhClock";
import { useRiderTask } from "@/api/rider";
import { Bell } from "@/features/notifications/Bell";
import { SupportIcon } from "@/features/support/SupportIcon";
import { cn } from "@/lib/cn";

import { isCurrent, NAV, type Role } from "./nav";

type AppShellProps = {
  role: Role;
  /** Role-specific header controls: search, area, cart, online switch. */
  header?: ReactNode;
  children: ReactNode;
};

const linkBase = "rounded-control px-3 py-2 font-bold text-muted hover:bg-canvas hover:text-ink";

/** UI1: riders get icons and big tap targets in the phone navigation. */
const RIDER_ICONS: Record<string, typeof House> = {
  "/rider": House,
  "/rider/tasks": Bike,
  "/rider/orders": ReceiptText,
  "/rider/earnings": Wallet,
  "/rider/account": UserRound,
};
const linkCurrent = "bg-canvas text-ink";

type NavProps = { role: Role; variant: "top" | "side" | "bottom" };

function NavLinks({ role, variant }: NavProps) {
  const pathname = usePathname();
  return NAV[role].map((item, index) => {
    const heading = variant === "side" && item.group && item.group !== NAV[role][index - 1]?.group ? item.group : null;
    const current = isCurrent(item, pathname, role);
    const Icon = role === "rider" && variant !== "top" ? RIDER_ICONS[item.href] : undefined;
    const side = variant === "side";
    const link = (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? "page" : undefined}
        className={cn(
          linkBase,
          current && linkCurrent,
          variant === "bottom" && "flex min-h-12 flex-1 shrink-0 items-center justify-center text-center text-sm",
          Icon && !side && "min-h-14 flex-col gap-0.5 text-xs font-semibold",
          Icon && current && "bg-brand-soft text-brand-strong",
          side && "flex w-full items-center gap-2",
          // UI40-3: the rider's desktop menu: icon rows, current as a pill.
          Icon && side && "min-h-11 gap-3 rounded-full px-4 font-semibold",
        )}
      >
        {Icon && <Icon aria-hidden="true" className={side ? "size-5" : "size-6"} />}
        {item.label}
      </Link>
    );
    if (!heading) return link;
    return [
      <p key={`group-${heading}`} className="mt-3 px-3 text-xs font-bold tracking-wide text-muted uppercase first:mt-0">
        {heading}
      </p>,
      link,
    ];
  });
}

/**
 * UI39-1: the rider's phone tab bar floats like an iPhone tab bar: a blurred
 * capsule inset from the edges, above the safe area. It never hides. Tasks
 * carries a dot while a delivery is active.
 */
function RiderTabBar() {
  const pathname = usePathname();
  const task = useRiderTask();
  const busy = Boolean(task.data?.order);
  return (
    <nav
      aria-label="Main (phone)"
      data-floating="true"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-stretch gap-1 rounded-full border border-white/60 bg-surface/85 p-1.5 shadow-[0_8px_32px_rgb(29_38_34/0.16),0_1px_3px_rgb(29_38_34/0.08)] ring-1 ring-line/60 backdrop-blur-xl backdrop-saturate-150 xl:hidden"
    >
      {NAV.rider.map((item) => {
        const current = isCurrent(item, pathname, "rider");
        const Icon = RIDER_ICONS[item.href];
        const dot = item.href === "/rider/tasks" && busy;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            aria-label={dot ? `${item.label}, delivery in progress` : undefined}
            className={cn(
              "relative flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] leading-none font-semibold whitespace-nowrap text-muted transition-colors motion-reduce:transition-none",
              current ? "bg-brand text-on-fill shadow-sm" : "hover:text-ink active:bg-canvas",
            )}
          >
            {Icon && <Icon aria-hidden="true" className="size-5" strokeWidth={current ? 2.4 : 2} />}
            {item.label}
            {dot && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-1.5 right-[calc(50%-1rem)] size-2 rounded-full ring-2",
                  current ? "bg-on-fill ring-brand" : "bg-brand ring-surface",
                )}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function Logo({ image }: { image: boolean }) {
  // UI38-1: riders see the real logo (the admin's), not the text placeholder.
  if (image)
    return (
      <Link href="/" aria-label="Openow home" className="shrink-0 rounded-control py-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
        <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={111} height={24} className="h-6 w-auto" />
      </Link>
    );
  return (
    <Link href="/" aria-label="Openow home" className="shrink-0 rounded-control bg-placeholder px-4 py-2 font-extrabold text-ink">
      Openow
    </Link>
  );
}

export function AppShell({ role, header, children }: AppShellProps) {
  const side = role !== "customer";
  const rider = role === "rider";
  const onSupport = usePathname() === "/rider/support";
  return (
    <div
      {...(rider ? { "data-app": "rider" } : {})}
      className={cn("min-h-screen bg-canvas pb-20 xl:pb-0", rider && `${adminFontClass} pb-[calc(6.5rem+env(safe-area-inset-bottom))]`)}
    >
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      <header className={cn("sticky top-0 z-30 border-b border-line bg-surface", rider && "bg-surface/90 backdrop-blur")}>
        <div className="mx-auto flex max-w-[90rem] items-center gap-3 px-4 py-3 xl:gap-4 xl:px-8">
          <Logo image={rider} />
          {/* UI19-7: shops and riders see the PH time beside the logo. */}
          {/* UI38-3: riders see it on Home, beside the greeting. */}
          {role === "merchant" && <PhClock compact className="text-muted" />}
          <div className="flex min-w-0 flex-1 items-center gap-3">{header}</div>
          <SupportIcon />
          <Bell />
          {!side && (
            <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
              <NavLinks role={role} variant="top" />
            </nav>
          )}
        </div>
      </header>

      <div
        className={cn(
          "mx-auto max-w-[90rem] px-4 py-4 xl:px-8 xl:py-6",
          side && "xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-8",
          rider && "xl:max-w-6xl",
        )}
      >
        {side && (
          <nav aria-label="Main" className="hidden self-start rounded-card border border-line bg-surface p-3 xl:sticky xl:top-24 xl:flex xl:flex-col xl:gap-1">
            <NavLinks role={role} variant="side" />
            {rider && <hr className="my-1.5 border-line" />}
            {rider && (
              <Link
                href="/rider/support"
                aria-current={onSupport ? "page" : undefined}
                className="flex min-h-11 items-center gap-3 rounded-full px-4 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:text-brand-strong"
              >
                <MessageCircle aria-hidden="true" className="size-5" />
                Openow support
              </Link>
            )}
          </nav>
        )}
        <main id="content" className="min-w-0">
          {children}
        </main>
      </div>

      {rider ? (
        <RiderTabBar />
      ) : (
        <nav
          aria-label="Main (phone)"
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-line bg-surface px-2 py-2 xl:hidden",
            rider && "bg-surface/95 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(29_38_34/0.05)] backdrop-blur",
          )}
        >
          <NavLinks role={role} variant="bottom" />
        </nav>
      )}
    </div>
  );
}

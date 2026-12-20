"use client";

/**
 * UI4-2 The admin console's frame (replaces AppShell for /admin): the work
 * rail on the left, a top bar (quick search, theme, the admin, sign out),
 * and the page. 1024 px and up: full rail. 768–1023: icon rail.
 * UI42-1 "Control room": the waiting strip sits above every page; phones get
 * a bottom bar (Dashboard, Orders, Waiting sheet, Menu sheet). The sign-in
 * page has no frame.
 */
import { ClipboardList, Hourglass, LayoutDashboard, Menu, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { useAdminCounts, useAdminRoles } from "@/api/admin";
import { useMe } from "@/api/auth";
import { PhClock } from "@/components/clock/PhClock";

import { TablePrefsProvider } from "../ui/tablePrefs";
import { AdminRoot, useAdminTheme } from "../AdminRoot";
import { IdleWatch } from "./IdleWatch";
import { AdminLogo } from "./AdminLogo";
import { ProfileMenu } from "./ProfileMenu";
import { NotificationsMenu } from "./NotificationsMenu";
import { MessengerMenu } from "../messages/MessengerMenu";
import { Drawer } from "../ui/drawer";
import { CommandPalette } from "./CommandPalette";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { useAdminKeys } from "./useKeys";
import { waitingLines } from "./routes";
import { Waiting, WaitingStrip, WorkRail } from "./WorkRail";
import { cn } from "@/lib/cn";

/* The old screens (until each is rebuilt) follow html.dark; keep them in step. */
function useLegacyDark(dark: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    const had = root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    return () => {
      root.classList.toggle("dark", had);
    };
  }, [dark]);
}

function Frame({ children }: { children: ReactNode }) {
  const me = useMe();
  const signedIn = me.data?.role === "admin";
  const counts = useAdminCounts(signedIn);
  const { theme } = useAdminTheme();
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  const [waitingSheet, setWaitingSheet] = useState(false);
  const pathname = usePathname();
  const searchButton = useRef<HTMLButtonElement>(null);
  // UI11-1: opened by keyboard (Ctrl K, /): focus returns with a visible ring.
  const openSearch = useCallback(() => {
    searchButton.current?.removeAttribute("data-pointer");
    setSearch(true);
  }, []);
  const closeSearch = useCallback(() => setSearch(false), []);
  const [help, setHelp] = useState(false);
  const openHelp = useCallback(() => setHelp(true), []);
  useAdminKeys(openSearch, openHelp);
  useLegacyDark(theme === "dark");
  const waiting = counts.data ? waitingLines(counts.data).reduce((sum, line) => sum + line.count, 0) : 0;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[72px_minmax(0,1fr)] lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-ad-surface focus:p-3">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-screen overflow-y-auto border-r border-ad-line bg-ad-surface px-3 py-4 md:block">
        <div className="mb-6">
          <AdminLogo />
        </div>
        <div className="hidden lg:block">
          <WorkRail counts={counts.data} failed={counts.isError} />
        </div>
        <div className="lg:hidden">
          <WorkRail counts={counts.data} failed={counts.isError} compact />
        </div>
      </aside>
      <div className="grid min-w-0 grid-rows-[auto_auto_1fr]">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-ad-line bg-ad-bg/95 px-4 py-2 max-[400px]:gap-1 max-[400px]:px-3 backdrop-blur md:px-6">
          <span className="md:hidden">
            <AdminLogo variant="bar" />
          </span>
          {/* UI7-1: search on the right, then the profile circle. */}
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 max-[400px]:gap-1">
            {/* UI19-7: Philippine date and time, left of the search (time only on phones). */}
            <span title="PH time" className="text-ad-muted">
              <PhClock className="hidden lg:inline" />
              {/* UI22: hidden on the narrowest phones (under 380 px) so the bar never widens the page. */}
              <PhClock compact className="lg:hidden max-[430px]:hidden" />
            </span>
            <button
              ref={searchButton}
              type="button"
              // UI11-1: opened with the mouse, focus comes back here without a ring.
              onClick={(event) => {
                setSearch(true);
                if (event.detail > 0) event.currentTarget.setAttribute("data-pointer", "");
              }}
              onKeyDown={(event) => event.currentTarget.removeAttribute("data-pointer")}
              className="flex min-h-10 items-center gap-2 rounded-lg border border-ad-line bg-ad-surface px-3 text-ad-muted hover:text-ad-ink sm:w-full sm:max-w-xl"
            >
              <Search aria-hidden="true" className="size-4" />
              <span className="hidden truncate sm:inline">Search orders, shops, riders, customers…</span>
              <span className="sr-only sm:hidden">Search</span>
              <kbd className="ml-auto hidden rounded border border-ad-line px-1.5 text-xs md:inline">Ctrl K</kbd>
            </button>
            {signedIn && <MessengerMenu />}
            {signedIn && <NotificationsMenu />}
            {signedIn && <ProfileMenu />}
          </div>
        </header>
        <WaitingStrip counts={counts.data} failed={counts.isError} />
        <main id="content" tabIndex={-1} className="min-w-0 px-4 pt-6 pb-28 max-[400px]:px-3 max-[400px]:pt-4 md:px-6 md:py-8 xl:px-8">
          {/* UI31-7 / UI33-1: an admin who isn't Full knows what their role allows. */}
          {signedIn && me.data?.admin_access && me.data.admin_access !== "full" && <RoleNote access={me.data.admin_access} />}
          {/* UI36-2: sign out after a while without activity. */}
          {signedIn && me.data?.admin_idle_minutes ? <IdleWatch minutes={me.data.admin_idle_minutes} /> : null}
          <div className="mx-auto max-w-[1440px]">
            <TablePrefsProvider enabled={signedIn}>{children}</TablePrefsProvider>
          </div>
        </main>
      </div>
      <nav
          aria-label="Admin (phone)"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-ad-line bg-ad-surface px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
        >
          {[
            { href: "/admin", label: "Dashboard", icon: LayoutDashboard, current: pathname === "/admin" },
            { href: "/admin/orders", label: "Orders", icon: ClipboardList, current: pathname.startsWith("/admin/orders") },
          ].map(({ href, label, icon: Icon, current }) => (
            <Link key={href} href={href} aria-current={current ? "page" : undefined} className={PHONE_TAB}>
              <span className={cn(PHONE_PILL, current && "bg-ad-green text-ad-on-fill")}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              {label}
            </Link>
          ))}
          <button type="button" onClick={() => setWaitingSheet(true)} className={PHONE_TAB}>
            <span className={cn(PHONE_PILL, "relative")}>
              <Hourglass aria-hidden="true" className="size-5" />
              {waiting > 0 && (
                <span aria-hidden="true" className="ad-num absolute -top-1 right-1 min-w-5 rounded-full bg-ad-amber px-1 text-xs font-extrabold text-on-sodium">
                  {waiting}
                </span>
              )}
            </span>
            <span>
              Waiting<span className="sr-only">{`, ${waiting}`}</span>
            </span>
          </button>
          <button type="button" onClick={() => setMenu(true)} className={PHONE_TAB}>
            <span className={PHONE_PILL}>
              <Menu aria-hidden="true" className="size-5" />
            </span>
            Menu
          </button>
        </nav>
      {waitingSheet && (
        <Drawer title="Waiting" onClose={() => setWaitingSheet(false)}>
          <Waiting counts={counts.data} failed={counts.isError} onNavigate={() => setWaitingSheet(false)} />
        </Drawer>
      )}
      {menu && (
        <Drawer side="left" title="Openow admin" onClose={() => setMenu(false)}>
          <WorkRail counts={counts.data} failed={counts.isError} onNavigate={() => setMenu(false)} />
        </Drawer>
      )}
      {search && <CommandPalette onClose={closeSearch} />}
      {counts.isError && counts.data && (
        <p className="sr-only" role="status">
          Counts may be out of date.
        </p>
      )}
      {help && <ShortcutsHelp onClose={() => setHelp(false)} />}
    </div>
  );
}

export function AdminFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // UI34-2: the setup page, like sign-in, is for people not signed in yet.
  if (pathname === "/admin/login" || pathname === "/admin/setup") return <>{children}</>;
  return (
    <AdminRoot>
      <Frame>{children}</Frame>
    </AdminRoot>
  );
}

const PHONE_TAB = "grid min-h-14 justify-items-center gap-0.5 text-xs font-semibold text-ad-muted";
const PHONE_PILL = "grid h-8 w-14 place-items-center rounded-full";

function RoleNote({ access }: { access: string }) {
  const roles = useAdminRoles();
  const role = roles.data?.find((r) => r.key === access);
  if (!role) return null;
  return (
    <p role="note" className="mb-4 rounded-lg bg-ad-raised px-4 py-2 text-sm text-ad-muted">
      {role.label} access: you can see everything. {role.summary} Anything else needs a Full admin.
    </p>
  );
}

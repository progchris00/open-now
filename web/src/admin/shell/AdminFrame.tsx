"use client";

/**
 * UI43 "Ink sidebar and board": the admin console's frame (replaces
 * AppShell for /admin). An ink sidebar with the five hubs and every page
 * (each with what waits on it), a thin paper top bar (search, the PH clock,
 * the admin's menus), then the page. Phones get the hubs at the bottom and
 * the hub's pages as tabs at the top. The sign-in page has no frame.
 */
import { Search } from "lucide-react";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { useAdminCounts, useAdminRoles } from "@/api/admin";
import { useMe } from "@/api/auth";
import { PhClock } from "@/components/clock/PhClock";

import { TablePrefsProvider } from "../ui/tablePrefs";
import { AdminRoot, useAdminTheme } from "../AdminRoot";
import { IdleWatch } from "./IdleWatch";
import { TopProgress } from "./TopProgress";
import { AdminLogo } from "./AdminLogo";
import { ProfileMenu } from "./ProfileMenu";
import { NotificationsMenu } from "./NotificationsMenu";
import { MessengerMenu } from "../messages/MessengerMenu";
import { CommandPalette } from "./CommandPalette";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { useAdminKeys } from "./useKeys";
import { FamilyTabs, PageTabs, PhoneHubs, Sidebar } from "./ControlBar";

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

  return (
    <div className="min-h-screen bg-ad-bg md:grid md:grid-cols-[72px_minmax(0,1fr)] lg:grid-cols-[256px_minmax(0,1fr)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-ad-surface focus:p-3">
        Skip to content
      </a>
      {/* UI43 (revised): the ink sidebar with every page and what waits on it. */}
      <aside data-bar aria-label="Sidebar" className="sticky top-0 hidden h-screen flex-col gap-6 overflow-y-auto overscroll-contain bg-ad-bar pt-4 md:flex">
        <div className="flex h-10 items-center px-5 max-lg:justify-center max-lg:px-0">
          <AdminLogo />
        </div>
        <Sidebar counts={counts.data} />
        {counts.isError && !counts.data && (
          <p role="status" className="mt-auto px-5 pb-4 text-sm text-ad-bar-muted max-lg:sr-only">
            Counts unavailable. The pages still work.
          </p>
        )}
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-ad-line bg-ad-bg/95 px-4 backdrop-blur max-[400px]:px-3 md:px-6 xl:px-8">
          <span className="md:hidden">
            <AdminLogo variant="themed" />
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
            className="flex min-h-10 items-center gap-2 rounded-lg border border-ad-line bg-ad-surface px-3 text-ad-muted hover:text-ad-ink max-md:ml-auto sm:w-full sm:max-w-md"
          >
            <Search aria-hidden="true" className="size-4" />
            <span className="hidden truncate sm:inline">Search orders, shops, riders, customers…</span>
            <span className="sr-only sm:hidden">Search</span>
            <kbd className="ml-auto hidden rounded border border-ad-line px-1.5 text-xs whitespace-nowrap md:inline">Ctrl K</kbd>
          </button>
          <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2 md:ml-auto">
            <span title="PH time" className="text-sm text-ad-muted max-lg:hidden">
              <PhClock />
            </span>
            {signedIn && <MessengerMenu />}
            {signedIn && <NotificationsMenu />}
            {signedIn && <ProfileMenu />}
          </div>
        </header>
        <TopProgress />
        <PageTabs counts={counts.data} />
        {counts.isError && !counts.data && (
          <p role="status" className="px-4 pt-3 text-sm text-ad-muted md:hidden">
            Counts unavailable. The pages still work.
          </p>
        )}
        <main
          id="content"
          tabIndex={-1}
          // UI43-2: room for the docked detail pane from 1280 px.
          className="min-w-0 px-4 pt-5 pb-28 max-[400px]:px-3 md:px-6 md:pt-6 md:pb-10 xl:px-8 xl:has-[[data-pane=narrow]]:pr-[30rem]! xl:has-[[data-pane=wide]]:pr-[34rem]! 2xl:has-[[data-pane=wide]]:pr-[38rem]!"
        >
          {/* UI31-7 / UI33-1: an admin who isn't Full knows what their role allows. */}
          {signedIn && me.data?.admin_access && me.data.admin_access !== "full" && <RoleNote access={me.data.admin_access} />}
          {/* UI36-2: sign out after a while without activity. */}
          {signedIn && me.data?.admin_idle_minutes ? <IdleWatch minutes={me.data.admin_idle_minutes} /> : null}
          <div className="mx-auto max-w-[1600px]">
            <FamilyTabs />
            <TablePrefsProvider enabled={signedIn}>{children}</TablePrefsProvider>
          </div>
        </main>
      </div>
      <PhoneHubs counts={counts.data} />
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

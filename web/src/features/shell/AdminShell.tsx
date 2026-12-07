"use client";

/**
 * UI3-2 Admin shell ("Forest Console"). Desktop: a full-height sidebar on
 * the night ground, collapsible to an icon rail, with a white top bar
 * (breadcrumb, command menu, bell). Phone: a bottom bar with the four busiest
 * pages and More, a sheet with every page and its waiting count.
 */
import { Ellipsis, Keyboard, LogOut, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState, useSyncExternalStore } from "react";

import { type AdminCounts, useAdminCounts } from "@/api/admin";
import { useMe, useSignOut } from "@/api/auth";
import { Dialog } from "@/components/ui/dialog";
import { Bell } from "@/features/notifications/Bell";
import { cn } from "@/lib/cn";

import { CommandMenu, useCommandShortcut } from "./CommandMenu";
import { isCurrent, NAV, type NavItem } from "./nav";
import { ShortcutsSheet, useShortcuts } from "./Shortcuts";
import { ThemeButton, useTheme } from "./theme";

/* The rail choice lives in localStorage; read it without a hydration mismatch. */
const SIDEBAR_KEY = "openow-admin-sidebar";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "collapsed";
  } catch {
    return false;
  }
}

function writeCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded");
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  listeners.forEach((listener) => listener());
}

function useCollapsed(): boolean {
  return useSyncExternalStore(subscribe, readCollapsed, () => false);
}

function waitingOf(item: NavItem, counts?: AdminCounts): number {
  return item.badge && counts ? counts[item.badge] : 0;
}

function Count({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs leading-5 font-bold text-on-fill tabular-nums",
        className,
      )}
    >
      {value}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

/** The openow.online mark: brand tile with "o" and the focus dot. With the
 * wordmark showing, the wordmark is the link's name (so what you see is what
 * a voice user says); as an icon alone it carries an aria-label. */
function Mark({ collapsed = false, onNight = true }: { collapsed?: boolean; onNight?: boolean }) {
  return (
    <Link
      href="/admin"
      aria-label={collapsed ? "Openow admin home" : undefined}
      className="flex shrink-0 items-center gap-2.5 rounded-control"
    >
      <span aria-hidden="true" className="relative grid size-9 place-items-center rounded-control bg-brand text-lg font-extrabold text-on-fill">
        o
        <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-focus" />
      </span>
      {!collapsed && (
        <span className={cn("text-lg font-extrabold tracking-tight", onNight ? "text-on-night" : "text-ink")}>
          openow<span className={onNight ? "text-night-muted" : "text-muted"}>.online</span>
          <span className="sr-only"> admin home</span>
        </span>
      )}
    </Link>
  );
}

function SideLinks({ collapsed, counts }: { collapsed: boolean; counts?: AdminCounts }) {
  const pathname = usePathname();
  return NAV.admin.map((item, index) => {
    const heading = item.group && item.group !== NAV.admin[index - 1]?.group ? item.group : null;
    const current = isCurrent(item, pathname, "admin");
    const waiting = waitingOf(item, counts);
    const Icon = item.icon;
    return [
      heading && (
        <p
          key={`group-${heading}`}
          className={cn(
            "mt-4 mb-1 px-3 text-xs font-bold tracking-wide text-night-muted uppercase first:mt-0",
            collapsed && "sr-only",
          )}
        >
          {heading}
        </p>
      ),
      heading && collapsed && index > 0 && (
        <hr key={`rule-${heading}`} aria-hidden="true" className="mx-3 my-2 border-night-line" />
      ),
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? "page" : undefined}
        title={collapsed ? item.label : undefined}
        className={cn(
          "relative flex min-h-10 items-center gap-3 rounded-control px-3 py-2 text-sm font-bold text-on-night/85 hover:bg-night-line hover:text-on-night",
          current && "bg-brand text-on-fill before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-focus hover:bg-brand",
          collapsed && "justify-center px-0",
        )}
      >
        {Icon && <Icon aria-hidden="true" className="size-5 shrink-0" />}
        <span className={cn("min-w-0 flex-1 truncate", collapsed && "sr-only")}>{item.label}</span>
        {waiting > 0 && <Count value={waiting} className={cn(collapsed && "absolute -top-1 right-1 min-w-4 px-1 text-[10px] leading-4")} />}
      </Link>,
    ];
  });
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join("") || "A"
  );
}

/** The signed-in admin, with sign out. In the sidebar and the phone sheet. */
function Account({ collapsed = false, onNight = true }: { collapsed?: boolean; onNight?: boolean }) {
  const me = useMe().data;
  const signOut = useSignOut();
  const router = useRouter();
  const name = me?.name || "Admin";
  return (
    <section
      aria-label="Signed in"
      className={cn("flex items-center gap-3", collapsed && "flex-col", onNight ? "text-on-night" : "text-ink")}
    >
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-strong"
      >
        {initials(name)}
      </span>
      <div className={cn("min-w-0 flex-1", collapsed && "sr-only")}>
        <p className="truncate text-sm font-bold">{me ? name : "Admin"}</p>
        {me?.mfa_verified && (
          <p className={cn("truncate text-xs", onNight ? "text-night-muted" : "text-muted")}>Authenticator on</p>
        )}
      </div>
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate(undefined, { onSuccess: () => router.push("/admin/login") })}
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-control",
          onNight ? "text-night-muted hover:bg-night-line hover:text-on-night" : "text-muted hover:bg-canvas hover:text-ink",
        )}
      >
        <LogOut aria-hidden="true" className="size-5" />
      </button>
    </section>
  );
}

function Breadcrumb() {
  const pathname = usePathname();
  const page = NAV.admin.find((item) => isCurrent(item, pathname, "admin"));
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
      <ol className="flex items-center gap-2 text-sm">
        <li>
          <Link href="/admin" className="font-bold text-muted hover:text-ink">
            Admin
          </Link>
        </li>
        {page && (
          <>
            <li aria-hidden="true" className="text-muted">
              /
            </li>
            <li className="min-w-0 truncate">
              <span aria-current="page" className="font-bold text-ink">
                {page.label}
              </span>
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

/** The phone bar's pages, busiest first. */
const PHONE_ORDER = ["/admin", "/admin/orders", "/admin/money", "/admin/approvals"];

function PhoneBar({ counts, onMore }: { counts?: AdminCounts; onMore: () => void }) {
  const pathname = usePathname();
  const item =
    "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-control text-xs font-bold text-muted";
  return (
    <nav
      aria-label="Main (phone)"
      className="fixed inset-x-0 bottom-0 z-30 flex gap-1 border-t border-line bg-surface px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] xl:hidden"
    >
      {PHONE_ORDER.map((href) => NAV.admin.find((entry) => entry.href === href)!).map((entry) => {
          const current = isCurrent(entry, pathname, "admin");
          const waiting = waitingOf(entry, counts);
          const Icon = entry.icon;
          return (
            <Link
              key={entry.href}
              href={entry.href}
              aria-current={current ? "page" : undefined}
              className={cn(item, current && "bg-brand-soft text-brand-strong")}
            >
              {Icon && <Icon aria-hidden="true" className="size-6" />}
              {entry.phone}
              {waiting > 0 && <Count value={waiting} className="absolute top-0.5 left-1/2 ml-2" />}
            </Link>
          );
        })}
      <button type="button" aria-label="More pages" onClick={onMore} className={item}>
        <Ellipsis aria-hidden="true" className="size-6" />
        More
      </button>
    </nav>
  );
}

function MoreSheet({ counts, onClose }: { counts?: AdminCounts; onClose: () => void }) {
  const pathname = usePathname();
  return (
    <Dialog title="All admin pages" onClose={onClose}>
      <ul className="grid gap-1 sm:grid-cols-2">
        {NAV.admin.map((item) => {
          const Icon = item.icon;
          const waiting = waitingOf(item, counts);
          const current = isCurrent(item, pathname, "admin");
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onClose}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-control px-3 font-bold hover:bg-canvas",
                  current && "bg-brand-soft text-brand-strong",
                )}
              >
                {Icon && <Icon aria-hidden="true" className="size-5 shrink-0 text-muted" />}
                <span className="flex-1">{item.label}</span>
                {waiting > 0 && <Count value={waiting} />}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 border-t border-line pt-4">
        <Account onNight={false} />
      </div>
    </Dialog>
  );
}

/** UI3-10: the sign-in page stands alone (its own split layout); every
 * other admin page gets the console. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin/login") return <>{children}</>;
  return <AdminConsole>{children}</AdminConsole>;
}

function AdminConsole({ children }: { children: ReactNode }) {
  const counts = useAdminCounts().data;
  const collapsed = useCollapsed();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  useCommandShortcut(() => setMenuOpen(true));
  useShortcuts(() => setKeysOpen(true));
  const theme = useTheme();

  return (
    <div className="min-h-screen bg-canvas pb-20 xl:pb-0">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      <div
        className={cn(
          "xl:grid xl:min-h-screen",
          collapsed ? "xl:grid-cols-[4.5rem_minmax(0,1fr)]" : "xl:grid-cols-[16rem_minmax(0,1fr)]",
        )}
      >
        <aside className="hidden bg-night text-on-night xl:sticky xl:top-0 xl:flex xl:h-screen xl:flex-col">
          <div className={cn("flex h-16 items-center border-b border-night-line px-4", collapsed && "justify-center px-0")}>
            <Mark collapsed={collapsed} />
          </div>
          <nav aria-label="Main" className={cn("flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-4", collapsed && "px-2")}>
            <SideLinks collapsed={collapsed} counts={counts} />
          </nav>
          <div className={cn("grid gap-3 border-t border-night-line p-3", collapsed && "justify-items-center")}>
            <Account collapsed={collapsed} />
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => writeCollapsed(!collapsed)}
              className="flex min-h-9 items-center gap-2 rounded-control px-2 text-xs font-bold text-night-muted hover:bg-night-line hover:text-on-night"
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" className="size-5" />
              ) : (
                <>
                  <PanelLeftClose aria-hidden="true" className="size-5" />
                  Collapse
                </>
              )}
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 border-b border-line bg-surface">
            <div className="flex h-16 items-center gap-3 px-4 xl:px-8">
              <div className="flex items-center gap-2 xl:hidden">
                <Mark onNight={false} collapsed />
                <span className="rounded-full bg-night px-2 py-0.5 text-xs font-bold text-on-night">Admin</span>
              </div>
              <Breadcrumb />
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-10 items-center gap-2 rounded-control border border-line bg-canvas px-3 text-sm text-muted hover:border-field md:w-72"
              >
                <Search aria-hidden="true" className="size-4 shrink-0" />
                <span className="sr-only md:not-sr-only md:flex-1 md:text-left">Search</span>
                <kbd className="hidden rounded border border-line bg-surface px-1.5 text-xs md:inline">Ctrl K</kbd>
              </button>
              <button
                type="button"
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (?)"
                onClick={() => setKeysOpen(true)}
                className="hidden size-10 place-items-center rounded-control text-muted hover:bg-canvas hover:text-ink md:grid"
              >
                <Keyboard aria-hidden="true" className="size-5" />
              </button>
              <ThemeButton theme={theme.theme} onNext={theme.next} />
              <Bell />
            </div>
          </header>
          <main id="content" className="mx-auto w-full max-w-[90rem] min-w-0 px-4 py-4 xl:px-8 xl:py-6">
            {children}
          </main>
        </div>
      </div>

      <PhoneBar counts={counts} onMore={() => setMoreOpen(true)} />
      {moreOpen && <MoreSheet counts={counts} onClose={() => setMoreOpen(false)} />}
      {menuOpen && <CommandMenu onClose={() => setMenuOpen(false)} />}
      {keysOpen && <ShortcutsSheet onClose={() => setKeysOpen(false)} />}
    </div>
  );
}

"use client";

/**
 * The layout shell for every role (S1-06.2).
 *
 * Phone: one column, bottom navigation. Desktop (xl, 1280 px+): customers get
 * top navigation; merchants and admins get side navigation with the page
 * beside it, never a stretched phone screen. Admin pages use their own frame
 * (src/admin/shell). UI41: riders get their own shell (RiderShell).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";

import { PhClock } from "@/components/clock/PhClock";
import { Dialog } from "@/components/ui/dialog";
import { RiderShell } from "@/features/rider/kit/RiderShell";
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
const linkCurrent = "bg-canvas text-ink";

type NavProps = { role: Role; variant: "top" | "side" | "bottom" };

function NavLinks({ role, variant }: NavProps) {
  const pathname = usePathname();
  return NAV[role].map((item, index) => {
    const heading = variant === "side" && item.group && item.group !== NAV[role][index - 1]?.group ? item.group : null;
    const current = isCurrent(item, pathname, role);
    const link = (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? "page" : undefined}
        className={cn(
          linkBase,
          current && linkCurrent,
          variant === "bottom" && "flex min-h-12 flex-1 shrink-0 items-center justify-center text-center text-sm",
          variant === "side" && "flex w-full items-center gap-2",
        )}
      >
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

function Logo() {
  return (
    <Link href="/" aria-label="Openow home" className="shrink-0 rounded-control bg-placeholder px-4 py-2 font-extrabold text-ink">
      Openow
    </Link>
  );
}

export function AppShell(props: AppShellProps) {
  if (props.role === "rider") return <RiderShell header={props.header}>{props.children}</RiderShell>;
  return <BaseShell {...props} />;
}

function BaseShell({ role, header, children }: AppShellProps) {
  const side = role !== "customer";
  return (
    <div data-bg={role} className="min-h-screen bg-canvas pb-20 xl:pb-0">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:p-2"
      >
        Skip to content
      </a>
      <header data-shell-chrome="" className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[90rem] items-center gap-3 px-4 py-3 xl:gap-4 xl:px-8">
          <Logo />
          {/* UI19-7: shops see the PH time beside the logo. */}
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

      <div className={cn("mx-auto max-w-[90rem] px-4 py-4 xl:px-8 xl:py-6", side && "xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-8")}>
        {side && (
          <nav
            data-shell-chrome=""
            aria-label="Main"
            className="hidden self-start rounded-card border border-line bg-surface p-3 xl:sticky xl:top-24 xl:flex xl:flex-col xl:gap-1"
          >
            <NavLinks role={role} variant="side" />
          </nav>
        )}
        <main id="content" className="min-w-0">
          {children}
        </main>
      </div>

      {role === "merchant" ? (
        <ShopPhoneBar />
      ) : (
        <nav
          data-shell-chrome=""
          aria-label="Main (phone)"
          className="fixed inset-x-0 bottom-0 z-30 flex gap-1 border-t border-line bg-surface px-2 py-2 xl:hidden"
        >
          <NavLinks role={role} variant="bottom" />
        </nav>
      )}
    </div>
  );
}

/** UI44-5: the shop's most used places on the phone bar; the rest behind More. */
const SHOP_BAR = ["/merchant/orders", "/merchant/chat", "/merchant/products", "/merchant/profile"];

function ShopPhoneBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const bar = SHOP_BAR.map((href) => NAV.merchant.find((item) => item.href === href)!);
  const rest = NAV.merchant.filter((item) => !SHOP_BAR.includes(item.href));
  const restCurrent = rest.some((item) => isCurrent(item, pathname, "merchant"));
  const bottom = "flex min-h-12 min-w-0 flex-1 items-center justify-center text-center text-sm";
  const link = (item: (typeof NAV)["merchant"][number], className: string, onClick?: () => void) => {
    const current = isCurrent(item, pathname, "merchant");
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onClick}
        aria-current={current ? "page" : undefined}
        className={cn(linkBase, current && linkCurrent, className)}
      >
        {item.label}
      </Link>
    );
  };
  return (
    <>
      <nav
        data-shell-chrome=""
        aria-label="Main (phone)"
        className="fixed inset-x-0 bottom-0 z-30 flex gap-1 border-t border-line bg-surface px-2 py-2 xl:hidden"
      >
        {bar.map((item) => link(item, bottom))}
        <button
          type="button"
          aria-haspopup="dialog"
          data-current={restCurrent ? "true" : undefined}
          onClick={() => setOpen(true)}
          className={cn(linkBase, restCurrent && linkCurrent, bottom)}
        >
          More
        </button>
      </nav>
      {open && (
        <Dialog title="More" onClose={() => setOpen(false)}>
          <div className="grid gap-1">{rest.map((item) => link(item, "flex min-h-12 items-center", () => setOpen(false)))}</div>
        </Dialog>
      )}
    </>
  );
}

"use client";

/**
 * UI90: the entry pages' frame (sign-in for customers, shops and riders; the
 * rider sign-up), one column at every size: the world's edited photo as the
 * top band (logo, language switch and the world's line on it), one centred
 * card over its edge holding the form, then the site footer. It replaces the
 * UI87 two-column split with its text-message stage.
 */
import Link from "next/link";
import { Bike, ChevronRight, type LucideIcon, ShoppingBag, Store } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { LanguageSwitch } from "@/i18n/LanguageSwitch";
import { cn } from "@/lib/cn";

export type World = "customer" | "merchant" | "rider";

export function worldFor(next: string | null | undefined): World {
  if (next?.startsWith("/rider")) return "rider";
  if (next?.startsWith("/merchant")) return "merchant";
  return "customer";
}

/** The number the way the text is addressed: +63 917 123 4567. */
export function formatTo(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("63")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean);
  return ["+63", ...groups].join(" ");
}

const WORLDS: Record<World, { line: string; other: string; href: string; tab: string; Icon: LucideIcon }> = {
  customer: {
    line: msg("Order from the shops in your town."),
    other: msg("Sign in as a customer"),
    href: "/sign-in?next=/",
    tab: msg("Customer"),
    Icon: ShoppingBag,
  },
  merchant: {
    line: msg("Run your shop on Openow."),
    other: msg("Sign in as a shop"),
    href: "/sign-in?next=/merchant",
    tab: msg("Shop"),
    Icon: Store,
  },
  rider: {
    line: msg("Deliver in your town, on your own time."),
    other: msg("Sign in as a rider"),
    href: "/sign-in?next=/rider",
    tab: msg("Rider"),
    Icon: Bike,
  },
};

/** UI91: the tab order (and the swipe order): customer, rider, shop. */
const ORDER: World[] = ["customer", "rider", "merchant"];

/** UI90: the edited, text-free photos (public/bg), cropped to keep the person in the band. */
const PHOTOS: Record<World, { src: string; crop: string }> = {
  customer: { src: "/bg/card-customer.webp", crop: "object-[30%_12%]" },
  merchant: { src: "/bg/card-merchant.webp", crop: "object-[64%_30%]" },
  rider: { src: "/bg/card-rider.webp", crop: "object-[74%_40%]" },
};

/** `embedded`: inside another page's <main> (the shop app), so no second main landmark. */
export function EntryFrame({ world, children, aside, embedded = false }: { world: World; children: ReactNode; aside?: ReactNode; embedded?: boolean }) {
  const t = useT();
  const Main = embedded ? "div" : "main";
  const tabs = useRef<Partial<Record<World, HTMLAnchorElement | null>>>({});
  const start = useRef<{ x: number; y: number } | null>(null);
  const others = ORDER.filter((w) => w !== world);
  // UI91: a sideways swipe on the card moves to the next role (left) or the previous (right).
  const onDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement;
    start.current = event.pointerType === "mouse" || target.closest("input, textarea, select, button, a") ? null : { x: event.clientX, y: event.clientY };
  };
  const onUp = (event: PointerEvent) => {
    const from = start.current;
    start.current = null;
    if (!from) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) < 56 || Math.abs(event.clientY - from.y) > Math.abs(dx) * 0.6) return;
    const at = ORDER.indexOf(world);
    const next = ORDER[(at + Math.sign(-dx) + ORDER.length) % ORDER.length];
    tabs.current[next]?.click();
  };
  const photo = PHOTOS[world];
  return (
    <div data-app="rider" data-world={world} className="flex min-h-dvh flex-col bg-canvas caret-brand selection:bg-brand-soft">
      {/* UI90: one column at every size; on phones the photo is the top band and the card overlaps its edge.
          UI92: on desktop the photo fills the whole stage behind the card, so no empty white sits around it. */}
      <div data-entry-stage="" className="relative isolate flex-1 lg:pb-20">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[18rem] overflow-hidden bg-[#0b2a1d] sm:h-[20rem] lg:h-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- an edited static photo, cropped by CSS */}
          <img src={photo.src} alt="" className={cn("size-full object-cover", photo.crop)} />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b2a1d]/70 via-[#0b2a1d]/35 to-[#0b2a1d]/90 lg:via-[#0b2a1d]/45" />
        </div>
        <header data-entry-band="" className="relative h-[18rem] text-white sm:h-[20rem] lg:h-auto lg:pb-12">
          <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-3 px-5 pt-5 sm:px-10 sm:pt-7">
            <Link
              href="/"
              aria-label={t("Openow home")}
              className="inline-block shrink-0 rounded-control py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
              <img src="/admin/logo/openow-logo-dark.png" alt="Openow" width={130} height={28} className="h-6 w-auto max-w-none sm:h-7" />
            </Link>
            <LanguageSwitch tone="dark" />
          </div>
          <div className="mx-auto max-w-[84rem] px-5 pt-24 sm:px-10 sm:pt-20 lg:pt-12">
            <p className="max-w-[34rem] font-[family-name:var(--font-display)] text-[1.625rem] leading-[1.08] font-extrabold tracking-tight text-balance sm:text-[2.25rem] lg:text-[3.25rem]">
              {t(WORLDS[world].line)}
            </p>
          </div>
        </header>

        <Main id={embedded ? undefined : "content"} className="relative z-10 mx-auto -mt-10 w-full max-w-[30rem] px-4 sm:-mt-16 lg:mt-0 lg:max-w-[32rem]">
          <div
            data-card=""
            onPointerDown={onDown}
            onPointerUp={onUp}
            onPointerCancel={() => (start.current = null)}
            className="m-rise grid touch-pan-y gap-6 rounded-[1.75rem] bg-surface p-6 shadow-[0_24px_60px_-28px_rgb(11_42_29/0.45)] ring-1 ring-line sm:p-8"
          >
            {/* UI91: who is signing in, as tabs with an icon; swipe the card sideways to switch. */}
            <nav aria-label={t("Sign in as")} className="-mx-2 -mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-canvas p-1 sm:-mx-3 sm:-mt-3">
              {ORDER.map((w) => {
                const { Icon } = WORLDS[w];
                const current = w === world;
                return (
                  <Link
                    key={w}
                    ref={(el) => {
                      tabs.current[w] = el;
                    }}
                    href={WORLDS[w].href}
                    replace
                    aria-current={current ? "page" : undefined}
                    data-role-tab={w}
                    className={cn(
                      "grid min-h-14 place-items-center gap-0.5 rounded-xl px-1 py-2 text-[0.8125rem] font-semibold transition-colors duration-150",
                      current ? "bg-surface text-brand shadow-sm ring-1 ring-line" : "text-muted hover:text-ink",
                    )}
                  >
                    <Icon aria-hidden="true" className="size-5" strokeWidth={current ? 2.4 : 2} />
                    {t(WORLDS[w].tab)}
                  </Link>
                );
              })}
            </nav>
            {/* The number field reads larger here; the form itself is unchanged. */}
            <div className="[&_input[inputmode=tel]]:text-xl [&_input[inputmode=tel]]:font-semibold [&_input[inputmode=tel]]:tracking-wide">{children}</div>
            {aside}
            {/* UI91: the other two roles as icon rows (the tabs above switch too). */}
            <nav aria-label={t("Other ways to sign in")} className="grid gap-2 border-t border-line pt-4">
              {others.map((w) => {
                const { Icon } = WORLDS[w];
                return (
                  <Link
                    key={w}
                    href={WORLDS[w].href}
                    replace
                    className="flex min-h-12 items-center gap-3 rounded-xl px-2 text-[0.9375rem] font-semibold text-ink transition-colors duration-150 hover:bg-canvas"
                  >
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
                      <Icon className="size-[1.125rem]" />
                    </span>
                    <span className="flex-1">{t(WORLDS[w].other)}</span>
                    <ChevronRight aria-hidden="true" className="size-4 text-muted" />
                  </Link>
                );
              })}
            </nav>
          </div>
        </Main>
      </div>
      <SiteFooter className="mt-16 sm:mt-20 lg:mt-0 lg:border-t-0" />
    </div>
  );
}

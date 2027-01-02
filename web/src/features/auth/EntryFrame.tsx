"use client";

/**
 * UI90: the entry pages' frame (sign-in for customers, shops and riders; the
 * rider sign-up), one column at every size: the world's edited photo as the
 * top band (logo, language switch and the world's line on it), one centred
 * card over its edge holding the form, then the site footer. It replaces the
 * UI87 two-column split with its text-message stage.
 */
import Link from "next/link";
import { Bike, type LucideIcon, ShoppingBag, Store } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";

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

const WORLDS: Record<World, { line: string; href: string; tab: string; Icon: LucideIcon }> = {
  customer: {
    line: msg("Order from the shops in your town."),
    href: "/sign-in?next=/",
    tab: msg("Customer"),
    Icon: ShoppingBag,
  },
  merchant: {
    line: msg("Run your shop on Openow."),
    href: "/sign-in?next=/merchant",
    tab: msg("Shop"),
    Icon: Store,
  },
  rider: {
    line: msg("Deliver in your town, on your own time."),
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
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; id: number; sideways: boolean } | null>(null);
  const arrived = useRef<number>(0);
  const [hint, setHint] = useState(false);
  const still = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const go = (step: number) => {
    const next = ORDER[(ORDER.indexOf(world) + step + ORDER.length) % ORDER.length];
    arrived.current = step;
    const el = card.current;
    if (!el || still()) return tabs.current[next]?.click();
    // UI94: the card flies off the way it was flicked, then the next role slides in.
    el.style.transition = "transform 180ms cubic-bezier(0.4, 0, 1, 1), opacity 180ms";
    el.style.transform = `translateX(${-step * 110}%) rotate(${-step * 8}deg)`;
    el.style.opacity = "0";
    window.setTimeout(() => tabs.current[next]?.click(), 170);
  };

  // A new role: slide in from the side the swipe came from (none on first load).
  useEffect(() => {
    const el = card.current;
    const step = arrived.current;
    arrived.current = 0;
    if (!el || !step || still()) {
      if (el) Object.assign(el.style, { transition: "", transform: "", opacity: "" });
      return;
    }
    el.style.transition = "none";
    el.style.transform = `translateX(${step * 40}%) rotate(${step * 4}deg)`;
    el.style.opacity = "0";
    void el.offsetWidth;
    el.style.transition = "transform 320ms cubic-bezier(0.16, 1, 0.3, 1), opacity 220ms";
    el.style.transform = "";
    el.style.opacity = "";
  }, [world]);

  // The first visit only: the card nudges sideways once, so people learn it swipes.
  useEffect(() => {
    try {
      if (localStorage.getItem("openow_swipe_hint")) return;
      localStorage.setItem("openow_swipe_hint", "1");
    } catch {
      return;
    }
    const timer = window.setTimeout(() => setHint(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  // UI91 → UI94: a swipe (finger or mouse) drags the card; let go past 72px and it changes role.
  const onDown = (event: PointerEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, button, a, [role=dialog]")) return;
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, sideways: false };
  };
  const onMove = (event: PointerEvent) => {
    const from = drag.current;
    const el = card.current;
    if (!from || !el || from.id !== event.pointerId) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.sideways) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag.current = null);
      if (Math.abs(dx) < 8) return;
      from.sideways = true;
      el.setPointerCapture?.(event.pointerId);
    }
    if (still()) return;
    el.style.transition = "none";
    el.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
  };
  const onUp = (event: PointerEvent) => {
    const from = drag.current;
    drag.current = null;
    const el = card.current;
    if (!from || !el) return;
    const dx = event.clientX - from.x;
    const far = Math.abs(dx) >= 72;
    if (far && Math.abs(event.clientY - from.y) <= Math.abs(dx) * 0.6) return go(Math.sign(-dx));
    el.style.transition = "transform 240ms cubic-bezier(0.16, 1, 0.3, 1)";
    el.style.transform = "";
  };
  const onCancel = () => {
    drag.current = null;
    if (card.current) card.current.style.transform = "";
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("input, textarea, select")) return;
    if (event.key === "ArrowLeft") go(-1);
    if (event.key === "ArrowRight") go(1);
  };
  const { Icon } = WORLDS[world];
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
          {/* UI94: a stack of cards: two paler ones peek out behind, so the card reads as swipeable. */}
          <div className="relative">
            <div aria-hidden="true" className="absolute inset-x-9 -bottom-5 h-full rounded-[1.75rem] bg-[#c9e4d3] ring-1 ring-brand/15" />
            <div aria-hidden="true" className="absolute inset-x-4 -bottom-2.5 h-full rounded-[1.75rem] bg-brand-soft ring-1 ring-brand/15" />
            <div
              ref={card}
              data-card=""
              data-hint={hint || undefined}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
              onKeyDown={onKey}
              onAnimationEnd={() => setHint(false)}
              className="m-rise relative grid cursor-grab touch-pan-y gap-5 rounded-[1.75rem] bg-surface p-5 shadow-[0_24px_60px_-28px_rgb(11_42_29/0.45)] ring-1 ring-line select-none active:cursor-grabbing data-[hint]:animate-[swipe-hint_1.1s_ease-in-out] sm:p-7 [&_input]:select-text [&_input]:cursor-text"
            >
              {/* UI95: the role's icon floats on the card's top-right corner. */}
              <span
                aria-hidden="true"
                data-role-icon=""
                className="absolute -top-6 right-5 grid size-14 place-items-center rounded-full bg-brand text-white shadow-[0_12px_28px_-10px_rgb(11_42_29/0.6)] ring-4 ring-surface sm:right-7"
              >
                <Icon className="size-6" strokeWidth={2.2} />
              </span>
              {/* Who is signing in, and where this card sits in the stack (the dots only show; swiping moves). */}
              <div className="flex items-center gap-3 pr-16">
                <p className="font-semibold text-brand">{t(WORLDS[world].tab)}</p>
                <span aria-hidden="true" data-dots="" className="flex items-center gap-1.5">
                  {ORDER.map((w) => (
                    <span key={w} className={cn("h-1.5 rounded-full transition-all duration-300", w === world ? "w-5 bg-brand" : "w-1.5 bg-line")} />
                  ))}
                </span>
              </div>
              {/* Screen readers and keyboards switch here; on screen, swiping does. */}
              <nav aria-label={t("Sign in as")} className="sr-only focus-within:not-sr-only focus-within:flex focus-within:gap-3 focus-within:text-sm">
                {ORDER.map((w) => (
                  <Link
                    key={w}
                    ref={(el) => {
                      tabs.current[w] = el;
                    }}
                    href={WORLDS[w].href}
                    replace
                    aria-current={w === world ? "page" : undefined}
                    data-role-tab={w}
                    className="font-semibold text-brand underline"
                  >
                    {t(WORLDS[w].tab)}
                  </Link>
                ))}
              </nav>
              {/* The number field reads larger here; the form itself is unchanged. */}
              <div className="[&_input[inputmode=tel]]:text-xl [&_input[inputmode=tel]]:font-semibold [&_input[inputmode=tel]]:tracking-wide">{children}</div>
              {aside}
            </div>
          </div>
        </Main>
      </div>
      <SiteFooter className="mt-16 sm:mt-20 lg:mt-0 lg:border-t-0" />
    </div>
  );
}

"use client";

/**
 * UI90: the entry pages' frame (sign-in for customers, shops and riders; the
 * rider sign-up), one column at every size: the world's edited photo as the
 * top band (logo, language switch and the world's line on it), one centred
 * card over its edge holding the form, then the site footer. It replaces the
 * UI87 two-column split with its text-message stage.
 */
import Link from "next/link";
import type { ReactNode } from "react";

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

const WORLDS: Record<World, { line: string; other: string; href: string }> = {
  customer: { line: msg("Order from the shops in your town."), other: msg("Signing in as a customer?"), href: "/sign-in?next=/" },
  merchant: { line: msg("Run your shop on Openow."), other: msg("Signing in as a shop?"), href: "/sign-in?next=/merchant" },
  rider: { line: msg("Deliver in your town, on your own time."), other: msg("Signing in as a rider?"), href: "/sign-in?next=/rider" },
};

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
  const others = (Object.keys(WORLDS) as World[]).filter((w) => w !== world);
  const photo = PHOTOS[world];
  return (
    <div data-app="rider" data-world={world} className="flex min-h-dvh flex-col bg-canvas caret-brand selection:bg-brand-soft">
      {/* UI90: one column at every size. The world's photo is the top band; the card overlaps its edge. */}
      <header data-entry-band="" className="relative isolate h-[18rem] overflow-hidden bg-[#0b2a1d] text-white sm:h-[20rem] lg:h-[26rem]">
        {/* eslint-disable-next-line @next/next/no-img-element -- an edited static photo, cropped by CSS */}
        <img src={photo.src} alt="" className={cn("absolute inset-0 -z-10 size-full object-cover", photo.crop)} />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-[#0b2a1d]/70 via-[#0b2a1d]/35 to-[#0b2a1d]/90" />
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

      <Main id={embedded ? undefined : "content"} className="relative z-10 mx-auto -mt-10 w-full max-w-[30rem] px-4 sm:-mt-16 lg:-mt-24">
        <div data-card="" className="m-rise grid gap-6 rounded-[1.75rem] bg-surface p-6 shadow-[0_24px_60px_-28px_rgb(11_42_29/0.45)] ring-1 ring-line sm:p-8">
          {/* The number field reads larger here; the form itself is unchanged. */}
          <div className="[&_input[inputmode=tel]]:text-xl [&_input[inputmode=tel]]:font-semibold [&_input[inputmode=tel]]:tracking-wide">{children}</div>
          {aside}
          <nav aria-label={t("Other ways to sign in")} className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4 text-sm text-muted">
            {others.map((w) => (
              <Link key={w} href={WORLDS[w].href} className="font-semibold text-ink underline-offset-4 hover:underline">
                {t(WORLDS[w].other)}
              </Link>
            ))}
          </nav>
        </div>
      </Main>
      <SiteFooter className="mt-16 sm:mt-20" />
    </div>
  );
}

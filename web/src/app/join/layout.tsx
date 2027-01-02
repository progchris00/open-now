"use client";

/**
 * UI51-1: Join stands on its own like sign-in (no app navigation).
 * UI86-1: the rider sign-up (/join/rider) brings its own frame.
 * UI88: the ink stage for the three doors; Sign in in the header.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SiteFooter } from "@/components/SiteFooter";
import { useT } from "@/i18n/I18nProvider";
import { LanguageSwitch } from "@/i18n/LanguageSwitch";

export default function JoinLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const t = useT();
  if (usePathname() === "/join/rider") return children;
  return (
    <div data-join-stage="" className="flex min-h-dvh flex-col bg-[#0b2a1d] text-white caret-white [color-scheme:dark] selection:bg-white/25">
      <header className="flex items-center justify-between gap-2 px-4 pt-5 sm:gap-4 sm:px-10 sm:pt-7">
        <Link
          href="/"
          aria-label={t("Openow home")}
          className="inline-block shrink-0 rounded-control py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="Openow" width={130} height={28} className="h-6 w-auto max-w-none sm:h-7" />
        </Link>
        <div className="flex items-center gap-2 sm:gap-5">
          <LanguageSwitch tone="dark" />
          <p className="text-[0.9375rem] text-white/75">
            <span className="max-sm:sr-only">{t("Already on Openow?")} </span>
            <Link
              href="/sign-in"
              className="rounded-sm font-semibold whitespace-nowrap text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {t("Sign in")}
            </Link>
          </p>
        </div>
      </header>
      <main id="content" className="grid flex-1 justify-items-center px-4 py-8 sm:px-10 lg:py-10">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

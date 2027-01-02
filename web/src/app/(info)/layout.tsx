"use client";

/** UI102: Openow's public pages (about, help, contact, terms): a light header, the page, the site footer. */
import Link from "next/link";

import { SiteFooter } from "@/components/SiteFooter";
import { useT } from "@/i18n/I18nProvider";
import { LanguageSwitch } from "@/i18n/LanguageSwitch";

export default function InfoLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const t = useT();
  return (
    <div data-info-page="" className="flex min-h-dvh flex-col bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-2 px-4 py-4 sm:px-10">
          <Link href="/" aria-label={t("Openow home")} className="inline-block shrink-0 rounded-control py-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
            <img src="/admin/logo/openow-logo-light.png" alt="Openow" width={130} height={28} className="h-6 w-auto max-w-none sm:h-7" />
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-4">
            <LanguageSwitch />
            <Link
              href="/sign-in"
              className="rounded-sm font-semibold whitespace-nowrap text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand"
            >
              {t("Sign in")}
            </Link>
          </div>
        </div>
      </header>
      <main id="content" className="flex-1 px-4 py-10 sm:px-10 sm:py-14">
        {children}
      </main>
      <SiteFooter className="mt-0" />
    </div>
  );
}

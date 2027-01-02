"use client";

import Link from "next/link";

import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

/** UI88-3: grouped by who you are, as delivery apps do; every link is a real route. */
const COLUMNS: [string, [string, string][]][] = [
  [
    msg("For customers"),
    [
      [msg("Start ordering"), "/sign-in?next=/"],
      [msg("Your orders"), "/orders"],
    ],
  ],
  [
    msg("For shops"),
    [
      [msg("Open your shop"), "/merchant"],
      [msg("Shop sign-in"), "/sign-in?next=/merchant"],
    ],
  ],
  [
    msg("For riders"),
    [
      [msg("Start delivering"), "/join/rider"],
      [msg("Rider sign-in"), "/sign-in?next=/rider"],
    ],
  ],
  [
    "Openow",
    [
      [msg("Sign in"), "/sign-in"],
      [msg("Privacy notice"), "/privacy"],
    ],
  ],
];

const footLink =
  "rounded-sm text-white/85 underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

/**
 * UI88-3: a full-width band (UI90b: the darker ink green, square; a hairline
 * parts it from the Join stage of the same colour): the logo and line, a
 * column per audience, the legal row. UI90: shared by Join and the sign-in pages.
 */
export function SiteFooter({ className }: { className?: string }) {
  const t = useT();
  return (
    <footer className={cn("mt-10 border-t border-white/10 bg-[#0b2a1d] px-5 text-white sm:px-10", className)}>
      <div className="mx-auto grid max-w-[84rem] gap-10 pt-12 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16 lg:pt-16">
        <div className="grid content-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="" width={150} height={32} className="h-8 w-auto justify-self-start" />
          <p className="max-w-[20rem] font-[family-name:var(--font-display)] text-[1.375rem] leading-snug font-bold">
            {t("Order from the shops in your town.")}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-4">
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={t(title)} className="grid content-start gap-3">
              <p className="font-semibold">{t(title)}</p>
              <ul className="grid gap-2.5 text-[0.9375rem]">
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className={footLink}>
                      {t(label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-3 border-t border-white/20 py-6 text-sm text-white/85">
        <p>© Openow 2027</p>
        <p>{t("Pay cash on delivery, or online.")}</p>
      </div>
    </footer>
  );
}

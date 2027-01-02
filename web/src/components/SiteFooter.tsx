"use client";

/**
 * UI88-3 → UI102: the site footer, after the big delivery apps: a brand block
 * (logo, line, social, contact), a column per audience plus Openow's own pages,
 * and a legal row. Contact and social details come from lib/siteInfo.ts.
 */
import { Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";

import { SocialIcons } from "@/components/SocialIcons";
import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { SITE, telHref } from "@/lib/siteInfo";

const COLUMNS: [string, [string, string][]][] = [
  [
    msg("For customers"),
    [
      [msg("Start ordering"), "/"],
      [msg("Your orders"), "/orders"],
      [msg("Help centre"), "/help"],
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
      [msg("About Openow"), "/about"],
      [msg("Contact us"), "/contact"],
      [msg("Sign in"), "/sign-in"],
    ],
  ],
];

const footLink =
  "rounded-sm text-white/85 underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

export function SiteFooter({ className }: { className?: string }) {
  const t = useT();
  return (
    <footer className={cn("mt-10 border-t border-white/10 bg-[#0b2a1d] px-5 text-white sm:px-10", className)}>
      <div className="mx-auto grid max-w-[84rem] gap-12 pt-12 pb-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)] lg:gap-16 lg:pt-16">
        <div className="grid content-start gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG, sized */}
          <img src="/admin/logo/openow-logo-dark.png" alt="" width={150} height={32} className="h-8 w-auto justify-self-start" />
          <p className="max-w-[22rem] font-[family-name:var(--font-display)] text-[1.375rem] leading-snug font-bold">
            {t("Order from the shops in your town.")}
          </p>
          <SocialIcons />
          <ul aria-label={t("Contact")} className="grid gap-2.5 text-[0.9375rem]">
            {SITE.email && (
              <li className="flex items-center gap-2.5">
                <Mail aria-hidden="true" className="size-4 shrink-0 text-white/70" />
                <a href={`mailto:${SITE.email}`} className={footLink}>
                  {SITE.email}
                </a>
              </li>
            )}
            {SITE.phone && (
              <li className="flex items-center gap-2.5">
                <Phone aria-hidden="true" className="size-4 shrink-0 text-white/70" />
                <a href={telHref(SITE.phone)} className={cn(footLink, "r-num")}>
                  {SITE.phone}
                </a>
              </li>
            )}
            {SITE.area && (
              <li className="flex items-center gap-2.5 text-white/85">
                <MapPin aria-hidden="true" className="size-4 shrink-0 text-white/70" />
                {SITE.area}
              </li>
            )}
          </ul>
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
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-white/20 py-6 text-sm text-white/85">
        <p>© Openow 2027</p>
        <nav aria-label={t("Legal")} className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/terms" className={footLink}>
            {t("Terms of service")}
          </Link>
          <Link href="/privacy" className={footLink}>
            {t("Privacy notice")}
          </Link>
        </nav>
        <p>{t("Pay cash on delivery, or online.")}</p>
      </div>
    </footer>
  );
}

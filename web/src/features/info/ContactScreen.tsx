"use client";

/** UI102: /contact: every way to reach Openow (details from lib/siteInfo.ts). */
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { SocialIcons } from "@/components/SocialIcons";
import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";
import { SITE, telHref } from "@/lib/siteInfo";

import { InfoPage } from "./InfoPage";

function Way({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4 rounded-card border border-line bg-surface p-5">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
        {icon}
      </span>
      <div className="grid gap-1">
        <h2 className="font-bold">{title}</h2>
        <div className="text-muted">{children}</div>
      </div>
    </li>
  );
}

export function ContactScreen() {
  const t = useT();
  const link = "font-semibold text-brand underline underline-offset-4";
  return (
    <InfoPage title={msg("Contact us")} lead={msg("We're here to help with orders, shops and deliveries.")}>
      <ul className="grid gap-4 sm:grid-cols-2">
        <Way icon={<MessageCircle className="size-5" />} title={t("Customer service chat")}>
          {t("The fastest way. Sign in, then open customer service from your order or your account.")}{" "}
          <Link href="/sign-in" className={link}>
            {t("Sign in")}
          </Link>
        </Way>
        {SITE.email && (
          <Way icon={<Mail className="size-5" />} title={t("Email")}>
            <a href={`mailto:${SITE.email}`} className={link}>
              {SITE.email}
            </a>
          </Way>
        )}
        {SITE.phone && (
          <Way icon={<Phone className="size-5" />} title={t("Phone")}>
            <a href={telHref(SITE.phone)} className={`${link} r-num`}>
              {SITE.phone}
            </a>
          </Way>
        )}
        {SITE.area && (
          <Way icon={<MapPin className="size-5" />} title={t("Where we deliver")}>
            {SITE.area}
          </Way>
        )}
      </ul>
      <section aria-labelledby="social" className="grid gap-3">
        <h2 id="social" className="text-xl font-bold">
          {t("Follow Openow")}
        </h2>
        <SocialIcons tone="light" />
      </section>
    </InfoPage>
  );
}

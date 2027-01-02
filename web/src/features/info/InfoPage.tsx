"use client";

/** UI102: the frame every info page shares: a title, a lead line, the body. */
import type { ReactNode } from "react";

import { useT } from "@/i18n/I18nProvider";

export function InfoPage({ title, lead, children, updated }: { title: string; lead: string; children: ReactNode; updated?: string }) {
  const t = useT();
  return (
    <article className="mx-auto grid w-full max-w-3xl gap-10">
      <header className="grid gap-3">
        <h1 className="font-[family-name:var(--font-display)] text-[clamp(2.25rem,5vw,3.25rem)] leading-[1.05] font-bold tracking-tight text-balance">
          {t(title)}
        </h1>
        <p className="max-w-[40rem] text-[1.125rem] text-muted">{t(lead)}</p>
        {updated && <p className="text-sm text-muted">{t("Last updated {date}", { date: updated })}</p>}
      </header>
      {children}
    </article>
  );
}

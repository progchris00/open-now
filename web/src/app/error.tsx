"use client";

/** Any page that crashes lands here (F1): a plain message, never a page name. */
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { richText } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";

type ErrorPageProps = { error?: Error & { digest?: string }; reset: () => void };

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  const t = useT();
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section
        role="alert"
        className="grid w-full max-w-[38rem] gap-4 rounded-card border border-line bg-surface p-6 md:p-12"
      >
        <h1 className="text-3xl font-bold">{t("Something went wrong")}</h1>
        <p className="text-muted">
          {error?.digest
            ? richText(t("This page could not be shown. Try again; if it keeps happening, tell the Openow team and mention code {code}."), {
                code: <span className="font-mono">{error.digest}</span>,
              })
            : t("This page could not be shown. Try again; if it keeps happening, tell the Openow team.")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={reset}>{t("Try again")}</Button>
          <Link href="/" className={buttonVariants({ variant: "secondary" })}>
            {t("Go home")}
          </Link>
        </div>
      </section>
    </main>
  );
}

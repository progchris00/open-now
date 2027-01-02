"use client";

import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";

/** Any address with no page (F1). */
export default function NotFound() {
  const t = useT();
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section className="grid w-full max-w-[38rem] gap-4 rounded-card border border-line bg-surface p-6 md:p-12">
        <h1 className="text-3xl font-bold">{t("Page not found")}</h1>
        <p className="text-muted">{t("The page you opened does not exist or has moved.")}</p>
        <Link href="/" className={buttonVariants({ className: "justify-self-start" })}>
          {t("Go home")}
        </Link>
      </section>
    </main>
  );
}

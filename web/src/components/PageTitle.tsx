"use client";

import { usePathname } from "next/navigation";

import { useT } from "@/i18n/I18nProvider";
import { pageTitle } from "@/lib/pageTitle";

/** UI75: one <title> for every page; React hoists it into the head. */
export function PageTitle() {
  const t = useT();
  return <title>{pageTitle(usePathname() ?? "/", t)}</title>;
}

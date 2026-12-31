"use client";

import { usePathname } from "next/navigation";

import { pageTitle } from "@/lib/pageTitle";

/** UI75: one <title> for every page; React hoists it into the head. */
export function PageTitle() {
  return <title>{pageTitle(usePathname() ?? "/")}</title>;
}

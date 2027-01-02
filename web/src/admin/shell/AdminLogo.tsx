"use client";

/**
 * UI43 The Openow logo. In the ink sidebar: the white artwork in both themes
 * (the round mark on the 72 px rail, the wordmark from 1024 px). On the
 * phone's paper top bar: the mark in the theme's tone. The link carries the name.
 */
import Image from "next/image";
import Link from "next/link";

import { useAdminTheme } from "../AdminRoot";

export function AdminLogo({ variant = "sidebar", onNavigate }: { variant?: "sidebar" | "themed"; onNavigate?: () => void }) {
  const { theme } = useAdminTheme();
  const tone = variant === "sidebar" || theme === "dark" ? "dark" : "light";
  return (
    <Link
      href="/admin"
      onClick={onNavigate}
      aria-label="Openow admin, go to the dashboard"
      className="inline-flex shrink-0 items-center gap-2 rounded-lg"
    >
      <Image src={`/admin/logo/openow-mark-${tone}.png`} alt="" width={32} height={32} className={variant === "sidebar" ? "size-8 lg:hidden" : "size-8"} />
      {variant === "sidebar" && (
        <Image src="/admin/logo/openow-logo-dark.png" alt="" width={148} height={32} className="hidden h-7 w-auto lg:block" priority />
      )}
    </Link>
  );
}

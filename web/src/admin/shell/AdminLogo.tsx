"use client";

/**
 * UI43-1 The Openow logo at the left of the ink control bar: the white
 * artwork in both themes (the bar is always ink); the round mark on phones
 * and tablets, the wordmark from 1280 px. The link carries the name.
 */
import Image from "next/image";
import Link from "next/link";

export function AdminLogo({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/admin"
      onClick={onNavigate}
      aria-label="Openow admin, go to the dashboard"
      className="inline-flex shrink-0 items-center gap-2 rounded-lg"
    >
      <Image src="/admin/logo/openow-mark-dark.png" alt="" width={32} height={32} className="size-8 xl:hidden" />
      <Image src="/admin/logo/openow-logo-dark.png" alt="" width={148} height={32} className="hidden h-7 w-auto xl:block" priority />
    </Link>
  );
}

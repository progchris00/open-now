"use client";

/**
 * UI7-8 The Openow logo, top left: the wordmark on the full rail, the round
 * "o" on the icon rail and the phone top bar. Green artwork on light, white
 * on dark, so it reads on both themes. The link carries the name.
 */
import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/cn";

import { useAdminTheme } from "../AdminRoot";

export function AdminLogo({ variant = "rail", onNavigate }: { variant?: "rail" | "bar"; onNavigate?: () => void }) {
  const { theme } = useAdminTheme();
  const tone = theme === "dark" ? "dark" : "light";
  return (
    <Link
      href="/admin"
      onClick={onNavigate}
      aria-label="Openow admin, go to the dashboard"
      className={cn("inline-flex items-center gap-2 rounded-lg", variant === "rail" && "px-2")}
    >
      <Image
        src={`/admin/logo/openow-mark-${tone}.png`}
        alt=""
        width={32}
        height={32}
        className={cn("size-8", variant === "rail" && "lg:hidden")}
      />
      {variant === "rail" ? (
        <Image
          src={`/admin/logo/openow-logo-${tone}.png`}
          alt=""
          width={148}
          height={32}
          className="hidden h-8 w-auto lg:block"
          priority
        />
      ) : (
        <span className="font-semibold text-ad-ink max-[400px]:sr-only">Admin</span>
      )}
    </Link>
  );
}

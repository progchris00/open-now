"use client";

/**
 * One account, two hats (X1). Riders and merchants can also order food as
 * customers: on the customer pages they get a way back to their work, and
 * on their own pages a way to order. Customers, admins and guests see
 * nothing.
 */
import Link from "next/link";

import { useMe } from "@/api/auth";
import { cn } from "@/lib/cn";

type Area = "customer" | "merchant" | "rider";

const BACK: Record<string, { href: string; label: string }> = {
  merchant: { href: "/merchant", label: "Back to my shop" },
  rider: { href: "/rider", label: "Back to rider mode" },
};

const linkClass =
  "shrink-0 rounded-control border border-line bg-surface px-3 py-1.5 text-sm font-bold text-ink hover:bg-canvas";

export function ModeSwitch({ area, className }: { area: Area; className?: string }) {
  const me = useMe();
  const role = me.data?.role;
  if (!role || !(role in BACK)) return null;

  if (area === "customer") {
    const back = BACK[role];
    return (
      <Link href={back.href} className={cn(linkClass, className)}>
        {back.label}
      </Link>
    );
  }
  return (
    <Link href="/" className={cn(linkClass, className)}>
      Order food
    </Link>
  );
}

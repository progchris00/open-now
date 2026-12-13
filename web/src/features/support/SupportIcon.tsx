"use client";

/**
 * UI18-2: Openow support in the shop's and rider's top bar (like the admin's
 * Messages icon): a chat bubble with how many messages from Openow are unread.
 */
import { MessageCircle } from "lucide-react";
import Link from "next/link";

import { useMe } from "@/api/auth";
import { useSupportUnread } from "@/api/inbox";

const HREF: Record<string, string> = { merchant: "/merchant/support", rider: "/rider/support" };

export function SupportIcon() {
  const me = useMe();
  const href = HREF[me.data?.role ?? ""];
  const unread = useSupportUnread(Boolean(href));
  if (!href) return null;
  const count = unread.data?.unread ?? 0;
  return (
    <Link href={href} className="relative grid size-10 shrink-0 place-items-center rounded-control hover:bg-canvas">
      <MessageCircle aria-hidden="true" className="size-6 text-ink" />
      <span className="sr-only">{count ? `Openow support, ${count} unread` : "Openow support"}</span>
      {count > 0 && (
        <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-xs font-bold text-on-fill">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}

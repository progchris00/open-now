"use client";

/**
 * UI58: what a person sees when an admin has paused their account (or shop):
 * why, until when, what they can't do, and customer service. Paused is not
 * locked: "Got it" closes it (remembered for this visit) so a merchant can
 * still pay a bill or a rider can still read their wallet.
 */
import { PauseCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { errorMessage } from "@/api/client";
import { useOwnSupport } from "@/api/inbox";
import { Button } from "@/components/ui/button";

import { type LockedSupport, SupportPanel } from "./LockedScreen";

type Who = "rider" | "shop" | "customer";

const TITLE: Record<Who, string> = {
  rider: "Your account is paused",
  shop: "Your shop is paused",
  customer: "Your account is paused",
};

const BLOCKED: Record<Who, string> = {
  rider: "You can't go online or take deliveries while paused.",
  shop: "Customers can't see your shop or order while it's paused. Orders already placed still finish.",
  customer: "You can look around, but you can't place orders while paused.",
};

function untilText(until: string | null | undefined): string {
  if (!until) return "Until Openow unpauses it";
  const at = new Date(until);
  const time = at.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
  const sameDay = at.toDateString() === new Date().toDateString();
  return sameDay ? `Until ${time} today` : `Until ${time}, ${at.toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" })}`;
}

type PausedNoticeProps = {
  who: Who;
  reason: string;
  until?: string | null;
  support: LockedSupport;
};

export function PausedNotice({ who, reason, until = null, support }: PausedNoticeProps) {
  const key = `paused-notice:${who}:${reason}:${until ?? ""}`;
  const [open, setOpen] = useState(() => typeof window === "undefined" || sessionStorage.getItem(key) !== "seen");
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);

  const close = () => {
    sessionStorage.setItem(key, "seen");
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    title.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        sessionStorage.setItem(key, "seen");
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, key]);

  if (!open) return null;
  const why = reason.trim();
  return (
    <div data-paused="" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="my-auto grid w-full max-w-lg gap-5 rounded-card border border-line bg-surface p-6 text-ink shadow-raised sm:p-8"
      >
        <span className="grid size-14 place-items-center rounded-full bg-warning-soft text-warning">
          <PauseCircle aria-hidden="true" className="size-7" />
        </span>
        <div className="grid gap-2">
          <h2 id={titleId} ref={title} tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
            {TITLE[who]}
          </h2>
          <p className="font-semibold text-warning">{untilText(until)}</p>
          <p className="text-muted">{BLOCKED[who]}</p>
        </div>
        <div className="grid gap-1 rounded-control border-l-4 border-warning bg-warning-soft/70 px-4 py-3">
          <p className="text-sm font-semibold text-warning">Reason from Openow</p>
          <p className="break-words">{why || "No reason was given."}</p>
        </div>
        <SupportPanel support={support} note="Questions about the pause? Openow replies here." />
        <Button variant="dark" size="lg" onClick={close}>
          Got it
        </Button>
      </div>
    </div>
  );
}

/** The paused notice with the person's own support thread (riders, shops, customers). */
export function PausedFor({ who, reason, until }: { who: Who; reason: string; until?: string | null }) {
  const { chat, send } = useOwnSupport(who === "customer" ? undefined : who);
  return (
    <PausedNotice
      who={who}
      reason={reason}
      until={until}
      support={{
        messages: chat.data?.messages ?? [],
        send: (body) => send.mutate(body),
        sending: send.isPending,
        error: send.error
          ? errorMessage(send.error, "The message could not be sent.")
          : chat.isError
            ? errorMessage(chat.error, "Customer service could not be loaded.")
            : "",
      }}
    />
  );
}

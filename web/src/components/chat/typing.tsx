"use client";

/**
 * UI20-4: "Kape Kalibo is typing…". Live "typing" hints (lib/live.ts) note the
 * time per channel ("thread:12" for admins, "support" for shops and riders);
 * the line shows for 6 seconds after the last hint.
 */
import { useRef, useSyncExternalStore } from "react";

import { api } from "@/api/client";

const SHOW_MS = 6_000;
const SEND_EVERY_MS = 3_000;
const active = new Set<string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

export function noteTyping(channel: string) {
  clearTimeout(timers.get(channel));
  timers.set(
    channel,
    setTimeout(() => {
      active.delete(channel);
      timers.delete(channel);
      changed();
    }, SHOW_MS),
  );
  if (!active.has(channel)) {
    active.add(channel);
    changed();
  }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function TypingLine({ channel, who, className }: { channel: string; who: string; className?: string }) {
  const on = useSyncExternalStore(subscribe, () => active.has(channel), () => false);
  if (!on) return null;
  return (
    <p role="status" className={className ?? "px-4 pb-1 text-xs italic opacity-80"}>
      {who} is typing…
    </p>
  );
}

/** Tell the other side I'm typing, at most every 3 seconds (errors ignored). */
export function useSendTyping(path: "support" | number) {
  const last = useRef(0);
  // `fresh`: a new message just started (the box was empty), so tell at once.
  return (fresh = false) => {
    const now = Date.now();
    if (!fresh && now - last.current < SEND_EVERY_MS) return;
    last.current = now;
    const call =
      path === "support"
        ? api.POST("/api/support-chat/typing")
        : api.POST("/api/admin/inbox/threads/{id}/typing", { params: { path: { id: path } } });
    void call.catch(() => undefined);
  };
}

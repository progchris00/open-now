"use client";

/**
 * UI18-4: instant updates. One Server-Sent Events stream per signed-in tab
 * (/api/events); each event names what changed and the matching queries
 * refetch at once. Polling stays as the fallback: slower while the stream is
 * up (liveInterval), back to normal when it drops. The browser reconnects by
 * itself (the server asks for 5 s).
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";

import { noteTyping } from "@/components/chat/typing";

import { liveAlert } from "./live-alert";

export const LIVE_KEYS: Record<string, string[]> = {
  // A shop or rider got a message from Openow.
  support: ["support-chat", "support-chat-unread"],
  // A shop or rider wrote to Openow (admins).
  inbox: ["inbox-threads", "inbox-messages"],
  // UI20-4: the other side read my messages ("Seen ✓✓"); no alert.
  seen: ["support-chat", "inbox-threads", "inbox-messages"],
  // UI20-3 (admins): an order was placed or moved on.
  orders: [
    "admin-orders",
    "admin-orders-table",
    "admin-orders-browse",
    "admin-order",
    "admin-dashboard",
    "admin-live-map",
    "admin-glance",
    "admin-stats",
    "admin-counts",
    "admin-dispatch",
    "admin-alerts",
    "admin-audit",
    // UI22-1: Cash & payments.
    "admin-money",
    "admin-cash-cases",
  ],
  // UI20-3 (admins): a shop, rider, document or QR changed (Approvals).
  approvals: ["admin-area-regions", "admin-area-region", "admin-counts", "admin-shops", "admin-riders", "admin-payment-qrs", "admin-shop-documents", "admin-shop", "admin-rider"],
  // UI20-3 (admins): a shop answered its check-in (Today's shops).
  checkins: ["admin-shops-today", "admin-shop-checkins", "admin-dashboard", "admin-glance"],
  // UI31-3 (admins): a new audit entry or complaint (bell, Notifications, activity).
  activity: ["admin-audit", "admin-counts", "admin-complaints"],
  // Any notification: pokes, new orders, offers, order updates.
  notification: [
    "notifications",
    "notifications-unread",
    "shop-orders",
    "merchant-checkin",
    "rider-offer",
    "rider-task",
    "rider-me",
    "my-orders",
    "my-order",
  ],
};

let connected = false;
const listeners = new Set<() => void>();
function setConnected(next: boolean) {
  if (connected === next) return;
  connected = next;
  listeners.forEach((fn) => fn());
}
export const liveState = () => connected;
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** The polling interval: `fast` when the stream is down, a minute when it is up. */
export function useLiveInterval(fast: number) {
  const live = useSyncExternalStore(subscribe, liveState, () => false);
  return live ? Math.max(fast, 60_000) : fast;
}

export function LiveUpdates({ signedIn, role }: { signedIn: boolean; role?: string }) {
  const client = useQueryClient();
  useEffect(() => {
    if (!signedIn || typeof EventSource === "undefined") return;
    const source = new EventSource("/api/events", { withCredentials: true });
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    for (const [kind, keys] of Object.entries(LIVE_KEYS)) {
      source.addEventListener(kind, () => {
        for (const key of keys) void client.invalidateQueries({ queryKey: [key] });
        liveAlert(kind, role);
      });
    }
    // UI20-4: "typing…" hints (no refetch, no alert).
    source.addEventListener("typing", (event) => {
      let thread: number | undefined;
      try {
        thread = (JSON.parse((event as MessageEvent).data) as { thread?: number }).thread;
      } catch {
        thread = undefined;
      }
      noteTyping(thread ? `thread:${thread}` : "support");
    });
    return () => {
      source.close();
      setConnected(false);
    };
  }, [signedIn, role, client]);
  return null;
}

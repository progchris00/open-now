"use client";

/**
 * UI41-5 (rider-ux-principles rule 6): when the signal drops, keep the last
 * data on screen and say how old it is. Shown only while offline.
 */
import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True while the browser says it has no connection. */
export function useOffline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine === false,
    () => false,
  );
}

export function agoLabel(at: number, now: number = Date.now()): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes} min ago`;
  return `Updated ${Math.floor(minutes / 60)} h ago`;
}

/** `updatedAt` is the query's dataUpdatedAt (0 when nothing has loaded). */
export function Freshness({ updatedAt }: { updatedAt: number }) {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <p role="status" className="flex items-start gap-3 rounded-card bg-sodium-soft px-4 py-3 text-sodium-ink">
      <WifiOff aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span className="grid">
        <span className="font-bold">You&apos;re offline. Showing what was saved.</span>
        {updatedAt > 0 && <span className="r-num text-sm">{agoLabel(updatedAt)}</span>}
      </span>
    </p>
  );
}

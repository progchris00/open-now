/**
 * UI36-2: when the admin last really used the desk (clicks, keys, scrolls),
 * shared across tabs. Requests made while nobody touched the page for a
 * minute are marked X-Background so they don't keep the session alive.
 */
export const ACTIVE_KEY = "openow-admin-active";
const BACKGROUND_AFTER = 60_000;

let lastInput = Date.now();
let lastSaved = 0;

export function markActive(): void {
  lastInput = Date.now();
  // Other tabs read this; write at most every 5 seconds.
  if (lastInput - lastSaved > 5_000 || lastSaved === 0) {
    lastSaved = lastInput;
    try {
      localStorage.setItem(ACTIVE_KEY, String(lastInput));
    } catch {
      /* private mode: this tab only */
    }
  }
}

/** The latest activity in this tab or any other. */
export function lastActive(): number {
  let shared = 0;
  try {
    shared = Number(localStorage.getItem(ACTIVE_KEY)) || 0;
  } catch {
    /* ignore */
  }
  return Math.max(lastInput, shared);
}

export function backgroundHeader(): boolean {
  return Date.now() - lastActive() > BACKGROUND_AFTER;
}

let onSignedOut: (() => void) | null = null;
export function setIdleHandler(handler: (() => void) | null): void {
  onSignedOut = handler;
}
/** The server signed this admin out for being idle (any request, even before the watcher starts). */
export function idleSignedOut(minutes?: number): void {
  if (onSignedOut) {
    onSignedOut();
    return;
  }
  if (typeof window === "undefined" || !window.location.pathname.startsWith("/admin") || window.location.pathname.startsWith("/admin/login")) return;
  const next = encodeURIComponent(window.location.pathname);
  const mins = minutes && minutes !== 30 ? `&mins=${minutes}` : "";
  window.location.replace(`${window.location.origin}/admin/login?next=${next}&why=idle${mins}`);
}

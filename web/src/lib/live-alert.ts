/**
 * UI20-2: a chime and (if turned on and allowed) a desktop notification when
 * a live event arrives while Openow isn't the window in front. The server
 * sends only the kind, so the words come from the kind and the person's
 * role. One alert at most every 3 seconds. The switches are the shared ones
 * from order-alert ("Sound" and "Browser notifications").
 */
import { beep, browserNotificationsOn, orderSoundOn } from "./order-alert";

type Alert = { title: string; link: string };
const QUIET_MS = 3_000;
let last = 0;

export function resetLiveAlert() {
  last = 0;
}

export function alertFor(kind: string, role: string | undefined): Alert | null {
  if (kind === "support") {
    return { title: "New message from Openow support", link: role === "rider" ? "/rider/support" : "/merchant/support" };
  }
  if (kind === "inbox") return { title: "New message from a shop or rider", link: "/admin/messages" };
  if (kind === "notification") return { title: "New on Openow", link: "/notifications" };
  return null;
}

export function liveAlert(kind: string, role: string | undefined) {
  if (typeof document === "undefined" || document.hasFocus()) return;
  const alert = alertFor(kind, role);
  if (!alert) return;
  const now = Date.now();
  if (now - last < QUIET_MS) return;
  last = now;
  // Shops already hear new orders from the board (order-alert).
  if (orderSoundOn() && !(role === "merchant" && kind === "notification")) beep();
  if (browserNotificationsOn() && typeof Notification !== "undefined" && Notification.permission === "granted") {
    const shown = new Notification(alert.title, {
      body: kind === "notification" ? "Open Openow to see it." : "Open Openow to read it.",
      tag: `openow-${kind}`,
    });
    shown.onclick = () => {
      window.focus();
      window.location.assign(alert.link);
    };
  }
}

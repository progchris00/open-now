/**
 * N1: the merchant's new-order alert: sound, vibration, a blinking tab
 * title and (only if turned on in Settings) a browser notification.
 * Browsers block sound until the page is tapped once; soundUnlocked() says
 * whether that happened, so the board can ask for the tap.
 */
const SOUND_KEY = "openow-order-sound";
const BROWSER_KEY = "openow-browser-notifications";

let unlocked = false;
const unlockListeners = new Set<() => void>();

export function soundUnlocked(): boolean {
  return unlocked;
}

export function onSoundUnlocked(listener: () => void): () => void {
  unlockListeners.add(listener);
  return () => unlockListeners.delete(listener);
}

export function unlockSound(): void {
  if (unlocked) return;
  try {
    const context = new AudioContext();
    void context.resume();
  } catch {
    // No audio here; the SMS still alerts the shop.
  }
  unlocked = true;
  unlockListeners.forEach((listener) => listener());
}

function flag(key: string, fallback: boolean): boolean {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === "on";
  } catch {
    return fallback;
  }
}

function setFlag(key: string, on: boolean): void {
  try {
    window.localStorage.setItem(key, on ? "on" : "off");
  } catch {
    // Private mode: keeps the default.
  }
}

export const orderSoundOn = () => flag(SOUND_KEY, true);
export const setOrderSound = (on: boolean) => setFlag(SOUND_KEY, on);
export const browserNotificationsOn = () => flag(BROWSER_KEY, false);
export const setBrowserNotifications = (on: boolean) => setFlag(BROWSER_KEY, on);

export function beep() {
  try {
    const context = new AudioContext();
    const tone = context.createOscillator();
    tone.connect(context.destination);
    tone.frequency.value = 880;
    tone.start();
    tone.stop(context.currentTime + 0.4);
  } catch {
    // Blocked audio; the SMS still alerts the shop.
  }
}

let blink: ReturnType<typeof setInterval> | null = null;

function blinkTitle(count: number) {
  if (blink || typeof document === "undefined") return;
  const original = document.title;
  const alert = `(${count}) New order`;
  blink = setInterval(() => {
    // The page (or a test's document) can be gone before the timer fires.
    if (typeof document === "undefined") {
      if (blink) clearInterval(blink);
      blink = null;
      return;
    }
    document.title = document.title === alert ? original : alert;
  }, 1000);
  const stop = () => {
    if (blink) clearInterval(blink);
    blink = null;
    if (typeof document === "undefined") return;
    document.title = original;
    window.removeEventListener("focus", stop);
  };
  if (document.hasFocus()) setTimeout(stop, 6000);
  window.addEventListener("focus", stop);
}

export function alertNewOrder(count: number): void {
  if (orderSoundOn()) beep();
  try {
    navigator.vibrate?.([300, 150, 300]);
  } catch {
    // No vibration on this device.
  }
  blinkTitle(count);
  if (
    browserNotificationsOn() &&
    typeof Notification !== "undefined" &&
    Notification.permission === "granted"
  ) {
    new Notification("New order at your shop", { body: "Open Openow to accept it." });
  }
}

/**
 * M8: merchants and riders can use the app as customers ("Customer mode").
 * Remembered on this device in localStorage; every tab follows the change.
 */
import { useSyncExternalStore } from "react";

const KEY = "openow-customer-mode";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function setCustomerMode(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private mode: the switch still works for this page.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => event.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCustomerMode(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

export function customerModeOn(): boolean {
  return typeof window !== "undefined" && read();
}

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { alertFor, liveAlert, resetLiveAlert } from "../live-alert";

const shown: { title: string; body?: string }[] = [];
class FakeNotification {
  static permission = "granted";
  onclick: (() => void) | null = null;
  constructor(title: string, options?: NotificationOptions) {
    shown.push({ title, body: options?.body });
  }
}

beforeEach(() => {
  shown.length = 0;
  resetLiveAlert();
  vi.stubGlobal("Notification", FakeNotification);
  window.localStorage.setItem("openow-browser-notifications", "on");
  vi.spyOn(document, "hasFocus").mockReturnValue(false);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("sounds and desktop notifications for live events (UI20-2)", () => {
  it("words and links per kind and role", () => {
    expect(alertFor("support", "merchant")).toEqual({ title: "New message from Openow support", link: "/merchant/support" });
    expect(alertFor("support", "rider")?.link).toBe("/rider/support");
    expect(alertFor("inbox", "admin")).toEqual({ title: "New message from a shop or rider", link: "/admin/messages" });
    expect(alertFor("notification", "customer")?.link).toBe("/notifications");
    expect(alertFor("orders", "admin")).toBeNull();
  });

  it("shows a desktop notification only when the tab is in the background, at most every 3 s", () => {
    liveAlert("support", "merchant");
    liveAlert("support", "merchant");
    expect(shown).toEqual([{ title: "New message from Openow support", body: "Open Openow to read it." }]);
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    resetLiveAlert();
    liveAlert("support", "merchant");
    expect(shown).toHaveLength(1);
  });

  it("nothing when notifications are off or not allowed", () => {
    window.localStorage.setItem("openow-browser-notifications", "off");
    liveAlert("inbox", "admin");
    window.localStorage.setItem("openow-browser-notifications", "on");
    FakeNotification.permission = "denied";
    resetLiveAlert();
    liveAlert("inbox", "admin");
    FakeNotification.permission = "granted";
    expect(shown).toHaveLength(0);
  });
});

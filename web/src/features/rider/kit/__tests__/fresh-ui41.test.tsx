import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Freshness, agoLabel } from "../Freshness";

const setOnline = (value: boolean) => {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => value });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
};

afterEach(() => setOnline(true));

describe("Freshness (UI41-5)", () => {
  it("says how old the shown data is in plain words", () => {
    const now = Date.parse("2026-12-20T10:00:00+08:00");
    expect(agoLabel(now - 20_000, now)).toBe("Updated just now");
    expect(agoLabel(now - 60_000, now)).toBe("Updated 1 min ago");
    expect(agoLabel(now - 5 * 60_000, now)).toBe("Updated 5 min ago");
    expect(agoLabel(now - 3 * 3600_000, now)).toBe("Updated 3 h ago");
  });

  it("shows only while offline, with the age of what's on screen", () => {
    const at = Date.now() - 5 * 60_000;
    render(<Freshness updatedAt={at} />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => setOnline(false));
    const note = screen.getByRole("status");
    expect(note.textContent).toContain("You're offline. Showing what was saved.");
    expect(note.textContent).toContain("Updated 5 min ago");
    act(() => setOnline(true));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("nothing to date when nothing has loaded yet", () => {
    vi.useFakeTimers();
    setOnline(false);
    render(<Freshness updatedAt={0} />);
    expect(screen.getByRole("status").textContent).not.toContain("Updated");
    vi.useRealTimers();
  });
});

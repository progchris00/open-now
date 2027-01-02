import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PhClock, phDateTime } from "../PhClock";

describe("Philippine date and time in the top bar (UI19-7)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T09:42:30Z")); // 5:42 PM in Manila
  });
  afterEach(() => vi.useRealTimers());

  it("formats Manila time whatever the device's zone", () => {
    expect(phDateTime(new Date("2026-12-13T09:42:30Z"))).toEqual({ date: "Sun, Dec 13", time: "5:42 PM", iso: "2026-12-13T17:42+08:00" });
  });

  it("shows date · time, names it PH time, and ticks on the minute", () => {
    render(<PhClock />);
    const time = screen.getByText("5:42 PM").closest("time")!;
    expect(time.getAttribute("datetime")).toBe("2026-12-13T17:42+08:00");
    expect(screen.getByText("Sun, Dec 13")).toBeTruthy();
    expect(screen.getByText(/Philippine time/)).toBeTruthy();
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByText("5:43 PM")).toBeTruthy();
  });

  it("time only when compact", () => {
    render(<PhClock compact />);
    expect(screen.queryByText("Sun, Dec 13")).toBeNull();
    expect(screen.getByText("5:42 PM")).toBeTruthy();
  });
});

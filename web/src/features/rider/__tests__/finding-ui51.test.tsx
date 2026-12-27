import { act, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Finding, onlineMinutes, ONLINE_SINCE_KEY } from "../ride/Finding";

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

describe("UI51-3 finding orders", () => {
  it("a dark live card: the heading, the area, a searching bar and a radar", () => {
    render(<Finding area="Kalibo" cash="1000.00" locationOff={false} online />);
    const card = screen.getByRole("region", { name: "Looking for orders near you" });
    expect(card.getAttribute("data-finding")).toBe("");
    expect(within(card).getByText("in Kalibo")).toBeTruthy();
    const bar = card.querySelector("[data-search-bar]");
    expect(bar?.getAttribute("aria-hidden")).toBe("true");
    expect(bar?.querySelector(".r-sweep")).toBeTruthy();
    expect(card.querySelectorAll(".r-pulse").length).toBe(2);
    expect(within(card).getByText("Your phone vibrates when an offer comes.")).toBeTruthy();
  });

  it("chips show the cash on hand and whether location is on", () => {
    const { rerender } = render(<Finding area="Kalibo" cash="1000.00" locationOff={false} online />);
    const chips = () => within(screen.getByRole("list", { name: "While you wait" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(chips()).toEqual(expect.arrayContaining(["Cash ₱1,000.00", "Location on"]));
    rerender(<Finding area="Kalibo" cash="1000.00" locationOff online />);
    expect(chips()).toEqual(expect.arrayContaining(["Location off"]));
  });

  it("counts the time online from when this phone went online, and ignores a bad stored time", () => {
    const now = new Date("2026-12-27T10:30:00Z").getTime();
    expect(onlineMinutes(String(now - 12 * 60_000), now)).toBe(12);
    expect(onlineMinutes(String(now + 60_000), now)).toBe(0);
    expect(onlineMinutes("nonsense", now)).toBe(0);
    expect(onlineMinutes(null, now)).toBe(0);
  });

  it("shows Online for N min and remembers the start on this phone", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-27T10:00:00Z"));
    render(<Finding area="Kalibo" cash="0.00" locationOff={false} online />);
    expect(localStorage.getItem(ONLINE_SINCE_KEY)).toBe(String(Date.now()));
    expect(screen.getByText("Online for under a minute")).toBeTruthy();
    act(() => vi.advanceTimersByTime(5 * 60_000));
    expect(screen.getByText("Online for 5 min")).toBeTruthy();
  });
});

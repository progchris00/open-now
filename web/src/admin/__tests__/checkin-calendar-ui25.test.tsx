import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CheckInCalendar } from "../shops/CheckInCalendar";

// 30 days ending Mon 2026-12-14; three answers.
const days = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 10, 15 + i));
  const date = d.toISOString().slice(0, 10);
  const answer = date === "2026-12-14" ? "usual" : date === "2026-12-13" ? "closed" : date === "2026-12-12" ? "different" : null;
  return { date, answer, answered_at: answer ? `${date}T01:02:00Z` : null };
});
const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, opens: day === 6 ? null : "08:00", closes: day === 6 ? null : "17:00", closed: day === 6 }));

describe("check-ins as a calendar (UI25-4)", () => {
  it("weeks from Monday with weekday headings and real dates", () => {
    render(<CheckInCalendar days={days} hours={hours} today="2026-12-14" />);
    const grid = screen.getByRole("grid", { name: "Check-ins, last 30 days" });
    expect(within(grid).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(within(grid).getByRole("gridcell", { name: "Mon, Dec 14: open as usual" })).toBeTruthy();
    expect(within(grid).getByRole("gridcell", { name: "Sun, Dec 13: closed" })).toBeTruthy();
    expect(within(grid).getByRole("gridcell", { name: "Sat, Dec 12: different hours" })).toBeTruthy();
    expect(within(grid).getByRole("gridcell", { name: "Sun, Nov 15: no answer" })).toBeTruthy();
    // Nov 15 2026 is a Sunday: the first week starts Mon Nov 9 with 6 blank days.
    expect(within(grid).getAllByRole("row").length).toBe(1 + 6);
    expect(screen.getByText("Answered 3 of 30 days · No answer 27")).toBeTruthy();
  });

  it("today is picked; picking a day shows its answer, time and usual hours", async () => {
    const user = userEvent.setup();
    render(<CheckInCalendar days={days} hours={hours} today="2026-12-14" />);
    const details = screen.getByRole("region", { name: "Day details" });
    expect(details.textContent).toContain("Monday, December 14");
    expect(details.textContent).toContain("Open as usual");
    expect(details.textContent).toContain("9:02 AM");
    expect(details.textContent).toContain("8:00 AM – 5:00 PM");
    await user.click(screen.getByRole("gridcell", { name: "Sun, Dec 13: closed" }));
    expect(details.textContent).toContain("Sunday, December 13");
    expect(details.textContent).toMatch(/Usual hours.*Closed/);
  });

  it("arrow keys move between days", async () => {
    const user = userEvent.setup();
    render(<CheckInCalendar days={days} hours={hours} today="2026-12-14" />);
    const todayCell = screen.getByRole("gridcell", { name: "Mon, Dec 14: open as usual" });
    todayCell.focus();
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Sun, Dec 13: closed");
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Sun, Dec 6: no answer");
  });
});

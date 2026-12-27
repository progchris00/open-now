import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CheckInCalendar } from "../areas/CheckInCalendar";

const days = Array.from({ length: 28 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 10, 30 + i));
  const date = d.toISOString().slice(0, 10);
  const answer = i < 3 ? null : i % 7 === 6 ? "closed" : i === 10 ? "different" : i === 20 ? null : "usual";
  return { date, answer };
});

describe("UI48-2 check-in calendar", () => {
  it("lays the last 4 weeks out Monday to Sunday with weekday headers", () => {
    render(<CheckInCalendar days={days} joinedOn="2026-12-03" today="2026-12-27" />);
    const grid = screen.getByRole("table", { name: "Check-ins, last 4 weeks" });
    expect(within(grid).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    // Nov 30 2026 is a Monday: four full weeks.
    expect(within(grid).getAllByRole("row")).toHaveLength(5);
  });

  it("names each day with its answer, marks today, and leaves days before joining blank", () => {
    render(<CheckInCalendar days={days} joinedOn="2026-12-03" today="2026-12-27" />);
    expect(screen.getByLabelText("Fri, Dec 11: Different hours")).toBeTruthy();
    expect(screen.getByLabelText("Sun, Dec 6: Closed")).toBeTruthy();
    expect(screen.getByLabelText("Mon, Dec 21: No answer")).toBeTruthy();
    expect(screen.getByLabelText("Mon, Nov 30: Not on Openow yet")).toBeTruthy();
    expect(screen.getByLabelText(/Sun, Dec 27: .*today/).getAttribute("aria-current")).toBe("date");
  });

  it("sums up the weeks and explains the colours with icons too", () => {
    render(<CheckInCalendar days={days} joinedOn="2026-12-03" today="2026-12-27" />);
    expect(screen.getByText(/Answered 24 of 25 days/)).toBeTruthy();
    const legend = screen.getByRole("list", { name: "Key" });
    expect(within(legend).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Usual hours", "Different hours", "Closed", "No answer"]);
    expect(legend.querySelectorAll("svg").length).toBe(4);
  });
});

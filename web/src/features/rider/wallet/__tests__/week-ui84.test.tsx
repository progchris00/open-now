import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { WeekChart } from "../WeekChart";

const DAYS = [
  { date: "2026-12-28", deliveries: 2, fees: "118.00" },
  { date: "2026-12-29", deliveries: 0, fees: "0.00" },
  { date: "2026-12-30", deliveries: 5, fees: "295.00" },
  { date: "2026-12-31", deliveries: 1, fees: "59.00" },
  { date: "2027-01-01", deliveries: 0, fees: "0.00" },
  { date: "2027-01-02", deliveries: 0, fees: "0.00" },
  { date: "2027-01-03", deliveries: 0, fees: "0.00" },
];

describe("UI84-5 Wallet week chart", () => {
  it("one bar per day, Monday first; each says its day, fee and deliveries", () => {
    render(<WeekChart days={DAYS} today="2026-12-31" />);
    const chart = screen.getByRole("group", { name: "This week by day" });
    const bars = within(chart).getAllByRole("button");
    expect(bars).toHaveLength(7);
    expect(bars[0].getAttribute("aria-label")).toBe("Mon, Dec 28: ₱118.00, 2 deliveries");
    expect(bars[2].getAttribute("aria-label")).toBe("Wed, Dec 30: ₱295.00, 5 deliveries");
  });

  it("starts on today and shows the picked day's figures", async () => {
    const user = userEvent.setup();
    render(<WeekChart days={DAYS} today="2026-12-31" />);
    const detail = screen.getByRole("status");
    expect(detail.textContent).toContain("Thursday, Dec 31");
    expect(detail.textContent).toContain("₱59.00");
    await user.click(screen.getByRole("button", { name: /^Wed, Dec 30/ }));
    expect(screen.getByRole("button", { name: /^Wed, Dec 30/ }).getAttribute("aria-pressed")).toBe("true");
    expect(detail.textContent).toContain("₱295.00");
    expect(detail.textContent).toContain("5 deliveries");
  });

  it("a week with nothing yet still draws, with a plain note", () => {
    render(<WeekChart days={DAYS.map((d) => ({ ...d, deliveries: 0, fees: "0.00" }))} today="2026-12-31" />);
    expect(screen.getByText("No deliveries yet this week.")).toBeTruthy();
  });
});

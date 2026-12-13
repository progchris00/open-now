import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DateRangeInput, rangeLabel } from "../date-range-input";
import { MonthInput, parseMonth } from "../month-input";

function Month({ initial = "2026-11", max, onChange = vi.fn() }: { initial?: string; max?: string; onChange?: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="m">Month</label>
      <MonthInput id="m" value={value} max={max} onChange={(v) => (setValue(v), onChange(v))} />
      <output>{value}</output>
    </>
  );
}

function Range({ from = "", to = "", maxDays, onChange = vi.fn() }: { from?: string; to?: string; maxDays?: number; onChange?: (f: string, t: string) => void }) {
  const [v, setV] = useState({ from, to });
  return (
    <>
      <span id="r">Dates</span>
      <DateRangeInput labelledBy="r" from={v.from} to={v.to} maxDays={maxDays} onChange={(f, t) => (setV({ from: f, to: t }), onChange(f, t))} />
      <output>{`${v.from}|${v.to}`}</output>
    </>
  );
}

describe("MonthInput (UI22-0)", () => {
  it("parses months", () => {
    expect(parseMonth("2026-11")).toBe("2026-11");
    expect(parseMonth("11/2026")).toBe("2026-11");
    expect(parseMonth("Nov 2026")).toBe("2026-11");
    expect(parseMonth("november 2026")).toBe("2026-11");
    expect(parseMonth("13/2026")).toBeNull();
  });

  it("shows the month, picks from a 12-month grid, years move, future months are off", async () => {
    const user = userEvent.setup();
    render(<Month max="2026-12" />);
    expect((screen.getByLabelText("Month") as HTMLInputElement).value).toBe("November 2026");
    await user.click(screen.getByRole("button", { name: "Open month picker" }));
    const dialog = screen.getByRole("dialog", { name: "Choose a month" });
    expect(within(dialog).getAllByRole("gridcell")).toHaveLength(12);
    expect(within(dialog).getByRole("button", { name: "November 2026" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(within(dialog).getByRole("button", { name: "Next year" }));
    expect(within(dialog).getByRole("button", { name: "January 2027" }).getAttribute("aria-disabled")).toBe("true");
    await user.click(within(dialog).getByRole("button", { name: "Previous year" }));
    await user.click(within(dialog).getByRole("button", { name: "March 2026" }));
    expect(screen.getByRole("status").textContent ?? screen.getByText("2026-03")).toBeTruthy();
    expect(screen.getByText("2026-03")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("typing a month works; Esc closes the picker", async () => {
    const user = userEvent.setup();
    render(<Month />);
    const box = screen.getByLabelText("Month");
    await user.clear(box);
    await user.type(box, "Feb 2026");
    expect(screen.getByText("2026-02")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open month picker" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("DateRangeInput (UI22-0)", () => {
  it("label text", () => {
    expect(rangeLabel("2026-12-03", "2026-12-09")).toBe("Dec 3 – Dec 9, 2026");
    expect(rangeLabel("2026-12-30", "2027-01-02")).toBe("Dec 30, 2026 – Jan 2, 2027");
    expect(rangeLabel("2026-12-03", "2026-12-03")).toBe("Dec 3, 2026");
    expect(rangeLabel("", "")).toBe("Any dates");
  });

  it("first click is the start, second the end, days between shaded; Apply saves both", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Range from="2026-12-01" to="2026-12-01" onChange={onChange} />);
    const field = screen.getByRole("button", { name: /Dates/ });
    expect(field.textContent).toContain("Dec 1, 2026");
    await user.click(field);
    const dialog = screen.getByRole("dialog", { name: "Choose dates" });
    const day = (n: number) => within(dialog).getAllByRole("button", { name: new RegExp(`December ${n}, 2026`) })[0];
    await user.click(day(3));
    await user.click(day(9));
    expect(day(5).dataset.range).toBe("between");
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-12-03", "2026-12-09");
    expect(screen.getByText("2026-12-03|2026-12-09")).toBeTruthy();
  });

  it("a click before the start starts again; presets fill both; Clear empties both; Esc cancels", async () => {
    const user = userEvent.setup();
    render(<Range from="2026-12-10" to="2026-12-12" />);
    await user.click(screen.getByRole("button", { name: /Dates/ }));
    let dialog = screen.getByRole("dialog");
    const day = (n: number) => within(dialog).getAllByRole("button", { name: new RegExp(`December ${n}, 2026`) })[0];
    await user.click(day(8));
    await user.click(day(4)); // before the start → new start
    await user.click(day(6));
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(screen.getByText("2026-12-04|2026-12-06")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Dates/ }));
    dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Last 7 days" }));
    await user.keyboard("{Escape}");
    expect(screen.getByText("2026-12-04|2026-12-06")).toBeTruthy(); // cancelled
    await user.click(screen.getByRole("button", { name: /Dates/ }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Clear" }));
    expect(screen.getByText("|")).toBeTruthy();
  });

  it("too long a range can't be applied, and says why", async () => {
    const user = userEvent.setup();
    render(<Range maxDays={3} from="2026-12-01" to="2026-12-01" />);
    await user.click(screen.getByRole("button", { name: /Dates/ }));
    const dialog = screen.getByRole("dialog");
    const day = (n: number) => within(dialog).getAllByRole("button", { name: new RegExp(`December ${n}, 2026`) })[0];
    await user.click(day(1));
    await user.click(day(10));
    expect(within(dialog).getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(true);
    expect(within(dialog).getByText("Pick up to 3 days.")).toBeTruthy();
  });
});

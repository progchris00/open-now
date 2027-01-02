import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DateInput, DatePresets, parseDate, presetRange } from "../date-input";

function Harness({ initial = "2026-12-10", onChange = vi.fn(), max }: { initial?: string; onChange?: (v: string) => void; max?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="d">Day</label>
      <DateInput
        id="d"
        value={value}
        max={max}
        onChange={(v) => {
          setValue(v);
          onChange(v);
        }}
      />
      <output>{value}</output>
    </>
  );
}

describe("DateInput (UI19-2)", () => {
  it("parses ISO and MM/DD/YYYY, rejects bad dates", () => {
    expect(parseDate("2026-12-05")).toBe("2026-12-05");
    expect(parseDate("12/5/2026")).toBe("2026-12-05");
    expect(parseDate("02/30/2026")).toBeNull();
    expect(parseDate("abc")).toBeNull();
  });

  it("shows MM/DD/YYYY and commits typed dates", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByLabelText("Day") as HTMLInputElement;
    expect(input.value).toBe("12/10/2026");
    await userEvent.clear(input);
    await userEvent.type(input, "2026-12-05");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-05");
  });

  it("the calendar: pick a day, arrow keys, Esc, disabled after max", async () => {
    const user = userEvent.setup();
    render(<Harness max="2026-12-12" />);
    await user.click(screen.getByRole("button", { name: "Open calendar" }));
    const dialog = screen.getByRole("dialog", { name: "Choose a date" });
    expect(within(dialog).getByText("December 2026")).toBeTruthy();
    const selected = within(dialog).getByRole("gridcell", { selected: true });
    expect(selected.getAttribute("aria-label")).toContain("December 10, 2026");
    expect(within(dialog).getByRole("button", { name: /December 13, 2026/ }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement?.getAttribute("aria-label")).toContain("December 11, 2026");
    await user.keyboard("{Enter}");
    expect(screen.getByText("2026-12-11", { selector: "output" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open calendar" }));
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("January 2027")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("presets give Manila ranges", async () => {
    const now = new Date("2026-12-13T10:00:00+08:00");
    expect(presetRange("today", now)).toEqual(["2026-12-13", "2026-12-13"]);
    expect(presetRange("yesterday", now)).toEqual(["2026-12-12", "2026-12-12"]);
    expect(presetRange("last7", now)).toEqual(["2026-12-07", "2026-12-13"]);
    expect(presetRange("month", now)).toEqual(["2026-12-01", "2026-12-13"]);
    expect(presetRange("lastMonth", now)).toEqual(["2026-11-01", "2026-11-30"]);
    const onPick = vi.fn();
    render(<DatePresets onPick={onPick} />);
    await userEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});

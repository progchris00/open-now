import { readFileSync } from "node:fs";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { OtpInput } from "../ui/otp";

function Harness({ onComplete }: { onComplete?: (v: string) => void }) {
  const [value, setValue] = useState("");
  return <OtpInput label="Code" value={value} onChange={setValue} onComplete={onComplete} />;
}

const boxes = () => within(screen.getByRole("group", { name: "Code" })).getAllByRole("textbox") as HTMLInputElement[];
const joined = () => boxes().map((b) => b.value).join("");

describe("six-box code (UI5-4)", () => {
  it("paste fills every box and completes once", () => {
    const done = vi.fn();
    render(<Harness onComplete={done} />);
    fireEvent.paste(boxes()[2], { clipboardData: { getData: () => "12 34 56" } });
    expect(joined()).toBe("123456");
    expect(done).toHaveBeenCalledWith("123456");
  });

  it("autofill landing in the first box spreads over all six", () => {
    render(<Harness />);
    fireEvent.change(boxes()[0], { target: { value: "654321" } });
    expect(joined()).toBe("654321");
  });

  it("Backspace on an empty box goes back; arrows move", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(boxes()[0], "123");
    expect(document.activeElement).toBe(boxes()[3]);
    await user.keyboard("{Backspace}");
    expect(joined()).toBe("12");
    expect(document.activeElement).toBe(boxes()[2]);
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(boxes()[1]);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(boxes()[2]);
    await user.click(boxes()[0]);
    await user.keyboard("9");
    expect(joined()).toBe("92");
  });

  it("fields get one focus ring (border and outline together)", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\[data-admin\] textarea:focus-visible \{\s+border-color: var\(--ad-focus\);\s+outline: 2px solid var\(--ad-focus\);\s+outline-offset: -1px;/);
  });
});

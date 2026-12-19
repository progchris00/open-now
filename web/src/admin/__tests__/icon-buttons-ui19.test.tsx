import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { IconButton } from "../ui/button";

const ROOT = join(__dirname, "..");
const WORDS = /<(Button|button)\b[^>]*>\s*(Close|Edit|Copy link|Copy as text|Try again|Delete|Remove)\s*<\/(Button|button)>/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : files(path);
    return name.endsWith(".tsx") ? [path] : [];
  });
}

describe("icons instead of words for utility buttons (UI19-6)", () => {
  it("no Close/Edit/Copy/Try again word buttons in the admin console", () => {
    const hits = files(ROOT).filter((path) => WORDS.test(readFileSync(path, "utf8")));
    expect(hits.map((p) => p.slice(ROOT.length))).toEqual([]);
  });

  it("IconButton has a name and a tooltip that shows on hover and keyboard focus", () => {
    render(
      <IconButton label="Close">
        <svg />
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "Close" });
    const tip = button.querySelector("[data-tooltip]");
    expect(tip?.textContent).toBe("Close");
    expect(tip?.getAttribute("aria-hidden")).toBe("true");
    // UI23-5: out of the layout until shown (a hidden tip never widens the page).
    expect(tip?.className).toContain("hidden");
    expect(tip?.className).toContain("group-hover:block");
    expect(tip?.className).toContain("group-focus-visible:block");
  });
});

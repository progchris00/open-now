import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AdminRoot, THEME_KEY } from "../AdminRoot";

const globals = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");

describe("overscroll background (UI7-2)", () => {
  it("while the admin is open, <html> carries the admin theme and loses it after", () => {
    localStorage.setItem(THEME_KEY, "dark");
    const { unmount } = render(<AdminRoot>page</AdminRoot>);
    expect(document.documentElement.getAttribute("data-admin-page")).toBe("dark");
    unmount();
    expect(document.documentElement.hasAttribute("data-admin-page")).toBe(false);
    localStorage.clear();
  });

  it("the page behind the console is the admin background, never the customer green, and does not bounce", () => {
    expect(globals).toMatch(/html\[data-admin-page\] \{[^}]*background-color: #f3f5f4;[^}]*overscroll-behavior-y: none;/);
    expect(globals).toMatch(/html\[data-admin-page="dark"\] \{[^}]*background-color: #151a18;/);
    expect(globals).toMatch(/html\[data-admin-page\] body \{[^}]*background-color: transparent;/);
  });
});

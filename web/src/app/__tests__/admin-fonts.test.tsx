import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { adminFontClass } from "../admin/fonts";

describe("admin fonts (UI5-0)", () => {
  it("Inter for the body and Poppins for headings, only under [data-admin]", () => {
    expect(adminFontClass).toBe("var-font-admin-body var-font-admin-heading");
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toContain("font-family: var(--font-admin-body");
    expect(css).toMatch(/\[data-admin\] h1,\s+\[data-admin\] h2,\s+\[data-admin\] \.ad-display \{\s+font-family: var\(--font-admin-heading/);
  });
});

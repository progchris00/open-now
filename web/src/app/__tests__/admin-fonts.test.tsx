import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { adminFontClass } from "../admin/fonts";
import { riderFontClass } from "../rider/fonts";

describe("admin fonts (UI42-1)", () => {
  it("Plus Jakarta Sans, shared with the rider app; no Inter or Poppins", () => {
    expect(adminFontClass).toBe(riderFontClass);
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toContain("font-family: var(--font-rider, \"Public Sans Variable\")");
    expect(css).not.toContain("--font-admin-heading");
    expect(css).toMatch(/\[data-admin\] h1,\s+\[data-admin\] \.ad-display \{\s+font-weight: 800;/);
  });
});

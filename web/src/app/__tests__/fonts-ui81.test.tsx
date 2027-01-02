import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { fontVariables } from "../fonts";

const css = readFileSync("src/app/globals.css", "utf8");

describe("UI81 → UI98 two fonts: Figtree and Instrument Sans", () => {
  it("both fonts are on the whole page", () => {
    expect(fontVariables).toContain("var-font-body");
    expect(fontVariables).toContain("var-font-display");
    expect(readFileSync("src/app/layout.tsx", "utf8")).toContain("fontVariables");
  });

  it("Figtree for text, Instrument Sans for headings; Inter and Poppins are gone", () => {
    const fonts = readFileSync("src/app/fonts.ts", "utf8");
    expect(fonts).toContain('import { Figtree, Instrument_Sans } from "next/font/google";');
    expect(fonts).not.toMatch(/\b(Inter|Poppins)\(/);
    expect(css).toMatch(/--font-sans: var\(--font-body\)/);
    expect(css).toMatch(/h1,\s*h2,\s*h3[^{]*\{[^}]*font-family: var\(--font-display\)/);
    expect(css).not.toMatch(/Arial|Public Sans|public-sans|--font-rider/);
    expect(existsSync("src/app/rider/fonts.ts")).toBe(false);
    expect(readFileSync("package.json", "utf8")).not.toContain("public-sans");
  });
});

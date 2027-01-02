import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** UI41-1: key text in the rider app meets 7:1 (WCAG AAA), day and night. */
const css = readFileSync(join(__dirname, "../../../../app/globals.css"), "utf8");
const block = (name: string) => {
  const start = css.indexOf(`/* rider-${name}: start */`);
  const end = css.indexOf(`/* rider-${name}: end */`);
  if (start < 0 || end < 0) throw new Error(`no rider-${name} block`);
  const vars: Record<string, string> = {};
  for (const [, key, value] of css.slice(start, end).matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)) vars[key] = value;
  return vars;
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const PAIRS: [string, string][] = [
  ["ink", "canvas"],
  ["ink", "surface"],
  ["muted", "surface"],
  ["muted", "canvas"],
  ["brand", "surface"],
  ["on-fill", "brand"],
  ["sodium-ink", "surface"],
  ["on-sodium", "sodium"],
  ["danger", "surface"],
];

describe("rider colours (UI41-1)", () => {
  for (const theme of ["day", "night"]) {
    it(`${theme}: key pairs reach 7:1`, () => {
      const vars = block(theme);
      for (const [fg, bg] of PAIRS) {
        expect(vars[fg], `${theme} --color-${fg}`).toBeTruthy();
        expect(vars[bg], `${theme} --color-${bg}`).toBeTruthy();
        expect(ratio(vars[fg], vars[bg]), `${theme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
      }
    });
  }
});

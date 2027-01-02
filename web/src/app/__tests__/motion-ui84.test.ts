import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "globals.css"), "utf8");
const block = css.slice(css.indexOf("===== UI84 motion: start"), css.indexOf("===== UI84 motion: end"));

describe("UI84-1 motion and shape tokens", () => {
  it("defines the duration and easing scale", () => {
    for (const token of ["--dur-instant: 100ms", "--dur-fast: 160ms", "--dur-base: 240ms", "--dur-slow: 360ms", "--dur-sheet: 500ms"]) {
      expect(block).toContain(token);
    }
    expect(block).toMatch(/--ease-out: cubic-bezier\(/);
    expect(block).toMatch(/--ease-sheet: cubic-bezier\(/);
  });

  it("keeps cards at 16px or less and sheets at 24px on rider and admin", () => {
    expect(block).toMatch(/\[data-app="rider"\],\s*\[data-admin\]\s*\{[^}]*--radius-card: 1rem;[^}]*--radius-dock: 1.5rem;/);
  });

  it("motion classes only move under no-preference and view transitions stop under reduce", () => {
    expect(block).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(block).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*::view-transition-old\(\*\)/);
    expect(block).not.toMatch(/transition:\s*all/);
  });

  it("provides the view transition classes the pages use", () => {
    for (const cls of [".fade-in", ".fade-out", ".slide-up", ".slide-down", ".nav-forward", ".nav-back"]) {
      expect(block).toContain(cls);
    }
  });
});

describe("UI84 fix: entrances leave no transform behind", () => {
  it("no m-* animation keeps its end state (a kept transform traps fixed docks)", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const block = css.slice(css.indexOf("===== UI84 motion: start"), css.indexOf("===== UI84 motion: end"));
    expect(block).not.toMatch(/animation:\s*m-[a-z-]+[^;]*\bboth\b/);
    expect(block).not.toMatch(/animation:\s*m-[a-z-]+[^;]*\bforwards\b/);
  });
});

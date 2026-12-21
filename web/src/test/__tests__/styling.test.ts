import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";


const SRC = join(__dirname, "..", "..");
const GLOBALS = "app/globals.css";

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

const sources = files(SRC).map((path) =>
  relative(SRC, path).split("\\").join("/"),
);

describe("styling is Tailwind only", () => {
  it("has no stylesheet except app/globals.css", () => {
    expect(sources.filter((path) => path.endsWith(".css"))).toEqual([GLOBALS]);
  });

  it("loads Tailwind and defines the design tokens in globals.css", () => {
    const css = readFileSync(join(SRC, GLOBALS), "utf8");

    expect(css).toContain('@import "tailwindcss";');
    expect(css).toMatch(/@theme\s*{[^}]*--color-brand:/);
  });

  it("never styles with inline style objects", () => {
    const offenders = sources
      .filter((path) => /\.tsx$/.test(path) && !path.includes("__tests__"))
      .filter((path) => /style=\{\{/.test(readFileSync(join(SRC, path), "utf8")));

    expect(offenders).toEqual([]);
  });
});

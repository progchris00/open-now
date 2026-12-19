import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * F1: a server page (no "use client") must never pass a function to a client
 * component. /admin/orders did (`<AdminGate>{() => ...}</AdminGate>`), and
 * Next.js refused it at runtime, so the page crashed.
 */
const APP = join(__dirname, "..");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : pages(path);
    return name === "page.tsx" ? [path] : [];
  });
}

describe("server pages", () => {
  it("never pass a render function to a Gate", () => {
    const broken = pages(APP).filter((path) => {
      const source = readFileSync(path, "utf8");
      const client = /^\s*["']use client["']/.test(source);
      return !client && /Gate>\s*\{\s*\(/.test(source);
    });

    expect(broken.map((path) => relative(APP, path))).toEqual([]);
  });
});

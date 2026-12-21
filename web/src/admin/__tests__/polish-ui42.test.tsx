import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { rangeWords } from "../reports/ReportsDesk";

const ADMIN = join(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : files(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("UI42-5 polish", () => {
  it("no all-caps labels in the admin (sentence case, per the ops-console checklist)", () => {
    const hits = files(ADMIN).filter((path) => /className="[^"]*\buppercase\b/.test(readFileSync(path, "utf8")));
    expect(hits.map((p) => p.slice(ADMIN.length))).toEqual([]);
  });

  it("report ranges in words, not ISO dates", () => {
    expect(rangeWords("2026-12-01", "2026-12-07")).toBe("Dec 1 to Dec 7, 2026");
    expect(rangeWords("2026-12-28", "2027-01-03")).toBe("Dec 28, 2026 to Jan 3, 2027");
    expect(rangeWords("2026-12-21", "2026-12-21")).toBe("Dec 21, 2026");
  });
});

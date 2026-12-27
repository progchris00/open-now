import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { inDates } from "../money/CashDesk";

describe("UI49 Cash & payments dates", () => {
  it("cash problems are kept when placed inside the Manila days chosen", () => {
    // 23:30 Manila on Dec 10 is 15:30 UTC.
    const iso = "2026-12-10T15:30:00Z";
    expect(inDates(iso, "", "")).toBe(true);
    expect(inDates(iso, "2026-12-10", "2026-12-10")).toBe(true);
    expect(inDates(iso, "2026-12-11", "")).toBe(false);
    expect(inDates(iso, "", "2026-12-09")).toBe(false);
  });

  it("the lists get a Dates range kept in the URL, and the server is asked for it", () => {
    const desk = readFileSync(join(__dirname, "../money/CashDesk.tsx"), "utf8");
    expect(desk).toContain("<DateRangeInput");
    expect(desk).toMatch(/params\.get\("from"\)/);
    expect(desk).toContain("Clear dates");
    const api = readFileSync(join(__dirname, "../../api/admin.ts"), "utf8");
    expect(api).toMatch(/useMoneyPayments\(page: number, q = "", dates/);
    expect(api).toMatch(/useMoneyReturns\(page: number, q = "", dates/);
  });
});

import { describe, expect, it } from "vitest";

import { formatPeso } from "../money";


describe("formatPeso", () => {
  it("formats API decimal strings and numbers as pesos", () => {
    expect(formatPeso("1234.5")).toBe("₱1,234.50");
    expect(formatPeso(5)).toBe("₱5.00");
  });
});

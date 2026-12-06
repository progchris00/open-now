import { describe, expect, it } from "vitest";

import { nextChange, type WeekDay } from "../week";

const split = (day: number): WeekDay => ({
  day,
  opens: "06:00",
  closes: "10:00",
  opens2: "16:00",
  closes2: "21:00",
  closed: false,
});
const week = [0, 1, 2, 3, 4, 5].map(split).concat({
  day: 6, opens: null, closes: null, opens2: null, closes2: null, closed: true,
});

describe("nextChange (M7)", () => {
  it("says when the shop closes or opens next", () => {
    expect(nextChange(week, 0, "09:30")).toBe("Closes in 30 min");
    expect(nextChange(week, 0, "07:00")).toBe("Open until 10:00 AM");
    expect(nextChange(week, 0, "12:00")).toBe("Opens at 4:00 PM");
    expect(nextChange(week, 0, "22:00")).toBe("Opens tomorrow at 6:00 AM");
    expect(nextChange(week, 5, "22:00")).toBe("Opens Monday at 6:00 AM");
  });
});

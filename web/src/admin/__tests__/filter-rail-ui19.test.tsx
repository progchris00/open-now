import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

describe("list pages use the shared filter kit (UI19-5; a top view bar since UI43-2)", () => {
  it.each(["approvals/ApprovalsDesk", "areas/ShopsTodayDesk", "shops/ShopsDesk", "riders/RidersDesk"])("%s uses the rail", (file) => {
    const source = readFileSync(join(__dirname, "..", `${file}.tsx`), "utf8");
    expect(source).toContain("<FilterRail");
  });
});


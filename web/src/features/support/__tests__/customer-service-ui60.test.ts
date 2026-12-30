import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI60 Help desk is now Customer service, with a headset icon", () => {
  // UI73: the rider shell has Messages instead of a Customer service link.
  it.each(["features/rider/me/RiderMe.tsx", "features/support/SupportIcon.tsx", "features/support/SupportChat.tsx"])(
    "%s",
    (file) => {
      const s = src(file);
      expect(s).not.toMatch(/>Help desk<|"Help desk|Help desk could/);
      expect(s).toContain("Customer service");
    },
  );

  it("the links use the headset icon", () => {
    for (const file of ["features/rider/me/RiderMe.tsx", "features/support/SupportIcon.tsx"]) {
      expect(src(file), file).toContain("<Headset");
    }
  });
});

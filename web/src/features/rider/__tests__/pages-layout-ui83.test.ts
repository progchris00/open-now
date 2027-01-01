import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", "..", "..", p), "utf8");

describe("UI83 rider pages: one centred column, no right-hand summaries", () => {
  it.each(["features/rider/wallet/RiderWallet.tsx", "features/rider/RiderOrders.tsx", "features/rider/messages/RiderInbox.tsx"])(
    "%s uses the shared page frame",
    (file) => {
      const src = read(file);
      expect(src).toContain("<RiderPage");
      expect(src).not.toContain("RiderColumns");
    },
  );

  it("UI84-3: Ride is map-first instead (map beside or above the cards)", () => {
    const src = read("features/rider/ride/RiderRide.tsx");
    expect(src).toContain("<RideLayout");
    expect(src).not.toContain("RiderColumns");
  });

  it("the frame is the Me width", () => {
    expect(read("features/rider/kit/layout.tsx")).toMatch(/export function RiderPage[\s\S]*max-w-\[40rem\][\s\S]*lg:max-w-\[56rem\]/);
  });
});

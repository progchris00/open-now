import { describe, expect, it } from "vitest";

import { describeKey, formatValue, knownSettings, rememberServerSettings, unitOf } from "@/features/admin/settings/catalog";

describe("server labels win everywhere (UI14-4)", () => {
  it("once the server's settings are known, labels, groups and units come from it", () => {
    rememberServerSettings([
      { key: "brand_new_minutes", label: "A brand new timer", group: "orders", prefix: "", suffix: "min" },
      { key: "delivery_base_fee", label: "Base delivery fee (server)", group: "delivery", prefix: "₱", suffix: "" },
    ]);
    expect(describeKey("brand_new_minutes")).toEqual({ group: "orders", label: "A brand new timer" });
    expect(describeKey("delivery_base_fee").label).toBe("Base delivery fee (server)");
    expect(unitOf("brand_new_minutes")).toEqual({ prefix: "", suffix: "min" });
    expect(formatValue("delivery_base_fee", 40)).toBe("₱40");
    expect(knownSettings().find((s) => s.key === "brand_new_minutes")?.label).toBe("A brand new timer");
  });
});

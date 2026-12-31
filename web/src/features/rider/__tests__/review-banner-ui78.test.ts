import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", "..", "..", p), "utf8");

describe("UI78 back in review", () => {
  it("the checklist says documents are being checked and lets the rider manage them", () => {
    const gate = read("features/rider/RiderGate.tsx");
    expect(gate).toContain("docs_changed_at");
    expect(gate).toContain("Openow is checking your documents");
    expect(gate).toContain("<DocumentManager");
  });

  it("Me uses the document manager; admins see updated documents", () => {
    expect(read("features/rider/me/RiderMe.tsx")).toContain("<DocumentManager");
    expect(read("admin/approvals/ApprovalsDesk.tsx")).toContain("Updated documents");
  });
});

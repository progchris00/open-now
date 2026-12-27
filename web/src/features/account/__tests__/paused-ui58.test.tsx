import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PausedNotice } from "../PausedNotice";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");
const support = { messages: [], send: vi.fn(), sending: false, error: "" };

describe("UI58 paused notice", () => {
  beforeEach(() => sessionStorage.clear());

  it("names the pause, the reason and until when, with customer service", () => {
    render(<PausedNotice who="rider" reason="Late deliveries" until="2026-12-27T15:00:00+08:00" support={support} />);
    expect(screen.getByRole("dialog", { name: "Your account is paused" })).toBeTruthy();
    expect(screen.getByText("Late deliveries")).toBeTruthy();
    expect(screen.getByText(/Until 3:00/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Customer service" })).toBeTruthy();
  });

  it("closes with Got it and stays closed for this visit", () => {
    const { unmount } = render(<PausedNotice who="shop" reason="Unpaid bill" until={null} support={support} />);
    expect(screen.getByRole("dialog", { name: "Your shop is paused" })).toBeTruthy();
    expect(screen.getByText("Until Openow unpauses it")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    render(<PausedNotice who="shop" reason="Unpaid bill" until={null} support={support} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("every role shows it when paused", () => {
    expect(src("features/rider/RiderGate.tsx")).toMatch(/status === "paused"[\s\S]{0,300}<PausedFor/);
    expect(src("features/merchant/MerchantGate.tsx")).toMatch(/status === "paused"[\s\S]{0,300}<PausedFor/);
    expect(src("app/(customer)/layout.tsx")).toContain("CustomerPaused");
  });

  it("admin restore and unpause are plain confirmations", () => {
    for (const file of ["admin/riders/RiderPage.tsx", "admin/riders/RiderBulk.tsx", "admin/approvals/ApprovalsDesk.tsx"]) {
      const s = src(file);
      expect(s, file).toContain("Unpause");
      expect(s, file).toContain('RESTORED_REASON');
    }
    expect(src("admin/orders/OrdersDesk.tsx")).toContain("Pause account");
  });
});

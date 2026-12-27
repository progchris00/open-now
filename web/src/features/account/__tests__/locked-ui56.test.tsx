import { readFileSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LockedScreen } from "../LockedScreen";

const src = (p: string) => readFileSync(join(__dirname, "../../..", p), "utf8");

describe("UI56 locked screen", () => {
  it("is a modal that names the lock and shows the reason", () => {
    render(<LockedScreen reason="Kept cash from orders" onSignOut={vi.fn()} />);
    const dialog = screen.getByRole("alertdialog", { name: "Your account has been disabled" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByText("Reason from Openow")).toBeTruthy();
    expect(screen.getByText("Kept cash from orders")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(document.activeElement?.id).toBe(dialog.getAttribute("aria-labelledby"));
  });

  it("says when no reason was given", () => {
    render(<LockedScreen reason="" onSignOut={vi.fn()} />);
    expect(screen.getByText("No reason was given.")).toBeTruthy();
  });

  it("sign-in shows it with a way back to another number", () => {
    const close = vi.fn();
    render(<LockedScreen reason="Fake orders" onClose={close} />);
    screen.getByRole("button", { name: "Use another number" }).click();
    expect(close).toHaveBeenCalled();
  });

  it("riders, shops and sign-in use it", () => {
    expect(src("features/rider/RiderGate.tsx")).toMatch(/status === "disabled"[\s\S]{0,200}<SignedInLock/);
    expect(src("features/merchant/MerchantGate.tsx")).toMatch(/status === "disabled"[\s\S]{0,200}<SignedInLock/);
    expect(src("api/auth.ts")).toContain("account_disabled");
    expect(src("features/auth/SignInScreen.tsx")).toContain("<LockedScreen");
  });

  it("admins disable a customer from the order drawer, with a reason", () => {
    expect(src("api/admin.ts")).toContain('"/api/admin/customers/{id}/status"');
    const desk = src("admin/orders/OrdersDesk.tsx");
    expect(desk).toContain("Disable account");
    expect(desk).toContain("Restore account");
    expect(desk).toMatch(/cap="trust"/);
  });
});

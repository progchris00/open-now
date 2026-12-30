import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn() }) }));
vi.mock("@/api/auth", () => ({ useSignOut: () => ({ mutate: vi.fn(), isPending: false, isError: false }) }));

import { AlreadyRegistered } from "../AlreadyRegistered";

describe("UI68 already registered", () => {
  it("warns that the number already has a rider account, with two ways out", () => {
    render(<AlreadyRegistered mobile="+639171234567" />);
    const dialog = screen.getByRole("alertdialog", { name: "This number is already registered" });
    expect(dialog.textContent).toContain("+63 917 123 4567 already has a rider account");
    expect(screen.getByRole("link", { name: "Go to my rider account" }).getAttribute("href")).toBe("/rider");
    expect(screen.getByRole("button", { name: "Use another number" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(replace).toHaveBeenCalledWith("/rider");
  });

  it("replaces the silent redirect and the inline 409 line", () => {
    const gate = readFileSync(join(__dirname, "../RiderGate.tsx"), "utf8");
    expect(gate).toMatch(/isRider\)? return <AlreadyRegistered|isRider\) return <AlreadyRegistered/);
    expect(gate).toContain("already_a_rider");
  });
});

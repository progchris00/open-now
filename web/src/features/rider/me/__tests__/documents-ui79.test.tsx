import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithQuery } from "@/test/render";

import { DocumentManager } from "../DocumentManager";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/me", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const RIDER = { id: 1, name: "Juan", status: "approved", has_license: true, has_selfie: false, orientation_done: true, docs_changed_at: null } as const;

describe("UI79 documents layout", () => {
  it("a received document has one row of three actions, named after it", () => {
    renderWithQuery(<DocumentManager rider={RIDER as never} />);
    const group = screen.getByRole("group", { name: "Driver's license actions" });
    expect(within(group).getByRole("button", { name: "View" })).toBeTruthy();
    expect(within(group).getByText("Replace")).toBeTruthy();
    expect(within(group).getByRole("button", { name: "Delete" })).toBeTruthy();
    expect(screen.getByText("Front side, clear and readable")).toBeTruthy();
  });

  it("a missing document gets a single Add photo action", () => {
    renderWithQuery(<DocumentManager rider={RIDER as never} />);
    const selfie = screen.getByRole("listitem", { name: "Selfie" });
    expect(within(selfie).getByText("Add photo")).toBeTruthy();
    expect(within(selfie).queryByRole("group")).toBeNull();
  });

  it("approved riders are told a change pauses deliveries; orientation sits in the same list", () => {
    renderWithQuery(<DocumentManager rider={RIDER as never} showOrientation />);
    expect(screen.getByText("Changing a document pauses deliveries until Openow checks it.")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Your documents" })).getByText("Orientation video")).toBeTruthy();
  });
});

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { DocumentManager } from "../DocumentManager";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/me", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const RIDER = { id: 1, name: "Juan Cruz", status: "approved", has_license: true, has_selfie: true, orientation_done: true, docs_changed_at: null } as const;

describe("UI78 rider documents", () => {
  it("each document can be viewed, replaced and deleted", () => {
    renderWithQuery(<DocumentManager rider={RIDER as never} />);
    const license = screen.getByRole("listitem", { name: "Driver's license" });
    expect(within(license).getByRole("button", { name: "View" })).toBeTruthy();
    expect(within(license).getByLabelText("Replace driver's license")).toBeTruthy();
    expect(within(license).getByRole("button", { name: "Delete" })).toBeTruthy();
  });

  it("viewing opens the rider's own photo", async () => {
    const user = userEvent.setup();
    renderWithQuery(<DocumentManager rider={RIDER as never} />);
    await user.click(within(screen.getByRole("listitem", { name: "Selfie" })).getByRole("button", { name: "View" }));
    const dialog = await screen.findByRole("dialog", { name: "Selfie" });
    expect(within(dialog).getByRole("img", { name: "Your selfie" }).getAttribute("src")).toBe("/api/rider/photos/selfie");
  });

  it("deleting on an approved account warns that deliveries stop until Openow approves", async () => {
    const user = userEvent.setup();
    let deleted = "";
    server.use(
      http.delete(`${API}/api/rider/photos/:kind`, ({ params }) => {
        deleted = String(params.kind);
        return HttpResponse.json({ ...RIDER, status: "pending", has_license: false, docs_changed_at: new Date().toISOString() });
      }),
    );
    renderWithQuery(<DocumentManager rider={RIDER as never} />);
    await user.click(within(screen.getByRole("listitem", { name: "Driver's license" })).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Delete your driver's license?" });
    expect(confirm.textContent).toMatch(/can't take deliveries until Openow approves/);
    expect(deleted).toBe("");
    await user.click(within(confirm).getByRole("button", { name: "Delete and stop deliveries" }));
    await vi.waitFor(() => expect(deleted).toBe("license"));
  });

  it("a delivery in progress blocks the change, with the reason", async () => {
    const user = userEvent.setup();
    server.use(http.delete(`${API}/api/rider/photos/:kind`, () => HttpResponse.json({ code: "busy", detail: "Finish your delivery first." }, { status: 409 })));
    renderWithQuery(<DocumentManager rider={RIDER as never} />);
    await user.click(within(screen.getByRole("listitem", { name: "Selfie" })).getByRole("button", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Delete and stop deliveries" }));
    expect(await screen.findByText("Finish your delivery first.")).toBeTruthy();
  });

  it("a missing document can be added, and a pending account gets no warning", async () => {
    renderWithQuery(<DocumentManager rider={{ ...RIDER, status: "pending", has_license: false } as never} />);
    const license = screen.getByRole("listitem", { name: "Driver's license" });
    expect(within(license).getByText("Missing")).toBeTruthy();
    expect(within(license).getByLabelText("Add driver's license")).toBeTruthy();
    expect(within(license).queryByRole("button", { name: "View" })).toBeNull();
  });
});

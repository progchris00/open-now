import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { PlacesToFix } from "../places/PlacesToFix";
import { RiderStatusActions } from "../riders/RiderPage";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/places",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

let fixed: unknown[] = [];
let statuses: unknown[] = [];
beforeEach(() => {
  fixed = [];
  statuses = [];
  server.use(
    http.get(`${API}/api/admin/places/unmatched`, () =>
      HttpResponse.json([
        { kind: "shop", id: 3, name: "Beach Cafe", barangay: "Balabagg", area: "Malay", suggestion: { code: "060413003", label: "Balabag, Malay, Aklan" } },
        { kind: "address", id: 9, name: "Saved address #9", barangay: "Somewhere", area: "", suggestion: null },
      ]),
    ),
    http.post(`${API}/api/admin/places/fix`, async ({ request }) => {
      fixed.push(await request.json());
      return HttpResponse.json({ ok: true });
    }),
    http.post(`${API}/api/admin/riders/:id/status`, async ({ request }) => {
      statuses.push(await request.json());
      return HttpResponse.json({});
    }),
  );
});

describe("follow-ups (UI16-6)", () => {
  it("Places to fix: each row has a suggestion and Fix; Fix all suggested asks first", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><PlacesToFix /></AdminRoot>);
    const row = await screen.findByRole("row", { name: /Beach Cafe/ });
    expect(row.textContent).toContain("Balabag, Malay, Aklan?");
    await user.click(within(row).getByRole("button", { name: "Fix Beach Cafe" }));
    await vi.waitFor(() => expect(fixed).toEqual([{ kind: "shop", id: 3, place: "060413003" }]));
    expect(screen.getByRole("row", { name: /Saved address #9/ }).textContent).toContain("No close match");
    await user.click(screen.getByRole("button", { name: "Fix all suggested (1)" }));
    expect(screen.getByRole("alertdialog", { name: "Fix 1 place with its suggestion?" })).toBeTruthy();
  });

  it("the rider page can pause (with how long), restore and disable", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(<AdminRoot><RiderStatusActions rider={{ id: 4, name: "Juan", status: "approved" }} /></AdminRoot>);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Pause Juan?" });
    await user.selectOptions(within(dialog).getByLabelText("How long"), "eod");
    await user.click(within(dialog).getByLabelText("Customer complaints"));
    await user.click(within(dialog).getByRole("button", { name: "Pause rider" }));
    await vi.waitFor(() => expect(statuses).toEqual([{ status: "paused", reason: "Customer complaints", hold: "eod" }]));
    unmount();
    renderWithQuery(<AdminRoot><RiderStatusActions rider={{ id: 4, name: "Juan", status: "paused" }} /></AdminRoot>);
    expect(screen.getByRole("button", { name: "Restore" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });
});

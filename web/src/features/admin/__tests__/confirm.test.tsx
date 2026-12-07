import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SettingsScreen } from "../SettingsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/settings" }));

describe("Admin confirmations (Q1)", () => {
  it("a setting change shows before and after; cancel sends nothing", async () => {
    let patched = false;
    server.use(
      http.get(`${API}/api/admin/settings`, () =>
        HttpResponse.json([
          { key: "accept_minutes", value: 5, updated_by: null, updated_at: "2026-11-30T08:00:00+08:00" },
        ]),
      ),
      http.patch(`${API}/api/admin/settings/accept_minutes`, () => {
        patched = true;
        return HttpResponse.json({ key: "accept_minutes", value: 15 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<SettingsScreen />);
    const row = (await screen.findByText("accept_minutes")).closest("li")!;
    const input = within(row).getByLabelText("Time for a shop to accept");
    await user.clear(input);
    await user.type(input, "15");
    await user.click(within(row).getByRole("button", { name: "Save" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText(/5 min → 15 min/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(patched).toBe(false);
  });
});

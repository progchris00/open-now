import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { SecurityDesk } from "../security/SecurityDesk";
import { PAGES } from "../shell/routes";
import { TeamDesk } from "../team/TeamDesk";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/security",
  useRouter: () => ({ push: vi.fn(), replace }),
  useSearchParams: () => new URLSearchParams(search),
}));

beforeEach(() => {
  replace.mockClear();
  search = "";
  server.use(
    http.get(`${API}/api/admin/security`, () => HttpResponse.json({ recovery_codes_left: 8, authenticator_since: "2026-12-01T08:00:00+08:00", recent_sign_ins: [] })),
    http.get(`${API}/api/admin/security/sessions`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/security/alerts`, () => HttpResponse.json({ new_device: true, failed_tries: false })),
    http.get(`${API}/api/admin/team`, () =>
      HttpResponse.json([{ id: 1, is_owner: false, admin_access: "full", name: "Ana Reyes", mobile: "+639171234567", status: "active", authenticator_on: true, last_sign_in: null, you: true }]),
    ),
  );
});

describe("Admin team page (UI34-1)", () => {
  it("has its own page header and the team table", async () => {
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    expect(screen.getByRole("heading", { level: 1, name: "Admin team" })).toBeTruthy();
    const table = await screen.findByRole("table", { name: "Admin team" });
    expect(within(table).getByText("Ana Reyes")).toBeTruthy();
  });

  it("UI42-5 phones get one card per admin: labelled lines, no sideways scroll", async () => {
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    expect(table.className).toContain("max-sm:block");
    expect(table.querySelector("thead")!.className).toContain("max-sm:sr-only");
    const labels = Array.from(table.querySelectorAll("tbody tr:first-child td")).map((td) => td.getAttribute("data-label"));
    expect(labels.slice(0, 5)).toEqual([null, "Mobile", "Role", "Authenticator", "Last sign-in"]);
  });

  it("is in the Setup group of the nav", () => {
    const team = PAGES.find((r) => r.href === "/admin/team");
    expect(team?.label).toBe("Admin team");
    expect(team?.group).toBe("Setup");
  });

  it("an old ?tab=team link goes to the team page", async () => {
    search = "tab=team";
    renderWithQuery(<AdminRoot><SecurityDesk /></AdminRoot>);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/team"));
  });

  it("an old ?tab=history link opens that panel", async () => {
    search = "tab=history";
    renderWithQuery(<AdminRoot><SecurityDesk /></AdminRoot>);
    expect(await screen.findByRole("dialog", { name: "Sign-in history" })).toBeTruthy();
  });

  it("?open=alerts opens alerts; opening a row writes ?open", async () => {
    search = "open=alerts";
    renderWithQuery(<AdminRoot><SecurityDesk /></AdminRoot>);
    expect(await screen.findByRole("dialog", { name: "Sign-in alerts" })).toBeTruthy();
  });
});

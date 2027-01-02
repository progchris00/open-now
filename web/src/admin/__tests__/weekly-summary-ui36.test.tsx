import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { SecurityDesk } from "../security/SecurityDesk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/security",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("open=alerts"),
}));

let saved: unknown[] = [];
let access = "full";

beforeEach(() => {
  saved = [];
  access = "full";
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "admin", admin_access: access, mfa_verified: true })),
    http.get(`${API}/api/admin/security`, () => HttpResponse.json({ recovery_codes_left: 8, authenticator_since: null, recent_sign_ins: [] })),
    http.get(`${API}/api/admin/security/sessions`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/security/alerts`, () => HttpResponse.json({ new_device: true, failed_tries: true, weekly_summary: false })),
    http.put(`${API}/api/admin/security/alerts`, async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json(body as object);
    }),
  );
});

describe("weekly summary choice (UI36-8)", () => {
  it("Full admins can turn it on", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><SecurityDesk /></AdminRoot>);
    const panel = await screen.findByRole("dialog", { name: "Sign-in alerts" });
    const weekly = await within(panel).findByRole("switch", { name: /Weekly summary of admin changes/ });
    await user.click(weekly);
    await vi.waitFor(() => expect(saved).toEqual([{ new_device: true, failed_tries: true, weekly_summary: true }]));
  });

  it("other roles don't see it", async () => {
    access = "finance";
    renderWithQuery(<AdminRoot><SecurityDesk /></AdminRoot>);
    const panel = await screen.findByRole("dialog", { name: "Sign-in alerts" });
    await within(panel).findByRole("switch", { name: /New device signs in/ });
    expect(within(panel).queryByRole("switch", { name: /Weekly summary/ })).toBeNull();
  });
});

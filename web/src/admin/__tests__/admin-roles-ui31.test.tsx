import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { SecurityDesk } from "../security/SecurityDesk";
import { AdminFrame } from "../shell/AdminFrame";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/security",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

let myAccess = "full";
let changed: unknown[] = [];
const team = () => [
  { id: 1, is_owner: false, admin_access: myAccess, name: "Ana Reyes", mobile: "+639171234567", status: "active", authenticator_on: true, last_sign_in: null, you: true },
  { id: 2, is_owner: false, admin_access: "full", name: "Ben Cruz", mobile: "+639181112222", status: "active", authenticator_on: true, last_sign_in: null, you: false },
];

beforeEach(() => {
  myAccess = "full";
  changed = [];
  server.use(
    http.get(`${API}/api/auth/me`, () =>
      HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana", status: "active", mfa_verified: true, admin_access: myAccess }),
    ),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json({})),
    http.get(`${API}/api/admin/roles`, () =>
      HttpResponse.json([
        { key: "full", label: "Full", summary: "Can change everything, including settings and roles.", caps: [] },
        { key: "support", label: "Support", summary: "Can message people, resolve complaints, assign riders and poke shops.", caps: [] },
      ]),
    ),
    http.get(`${API}/api/admin/security`, () => HttpResponse.json({ recovery_codes_left: 8, authenticator_since: "2026-12-01T08:00:00+08:00", recent_sign_ins: [] })),
    http.get(`${API}/api/admin/team`, () => HttpResponse.json(team())),
    http.post(`${API}/api/admin/team/:id/access`, async ({ params, request }) => {
      const body = (await request.json()) as { access: string };
      changed.push({ id: Number(params.id), ...body });
      return HttpResponse.json({ ...team()[1], admin_access: body.access });
    }),
  );
});

describe("admin roles (UI31-7)", () => {
  it("a Full admin sees each role and can change another admin's, with a confirm", async () => {
    renderWithQuery(<AdminRoot><SecurityDesk initialTab="team" /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    expect(within(table).queryByRole("combobox", { name: /Role for Ana Reyes/ })).toBeNull(); // not your own
    await userEvent.selectOptions(await within(table).findByRole("combobox", { name: "Role for Ben Cruz" }), "support");
    const confirm = await screen.findByRole("alertdialog", { name: "Change Ben Cruz to Support?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Change role" }));
    await vi.waitFor(() => expect(changed).toEqual([{ id: 2, access: "support" }]));
  });

  it("a Support admin sees roles but can't change them", async () => {
    myAccess = "support";
    renderWithQuery(<AdminRoot><SecurityDesk initialTab="team" /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    expect((await within(table).findAllByText("Support")).length).toBeGreaterThan(0);
    expect(within(table).queryByRole("combobox")).toBeNull();
  });

  it("a Support admin is told what their role allows", async () => {
    myAccess = "support";
    renderWithQuery(<AdminFrame><p>page</p></AdminFrame>);
    expect(await screen.findByText(/Support access: you can see everything/)).toBeTruthy();
  });
});

describe("switched-off admins (UI32-2)", () => {
  it("are hidden until asked for", async () => {
    const asked: string[] = [];
    server.use(
      http.get(`${API}/api/admin/team`, ({ request }) => {
        const all = new URL(request.url).searchParams.get("all") === "1";
        asked.push(all ? "all" : "active");
        return HttpResponse.json(all ? [...team(), { ...team()[1], id: 9, name: "Old Admin", status: "disabled" }] : team());
      }),
    );
    renderWithQuery(<AdminRoot><SecurityDesk initialTab="team" /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    expect(within(table).queryByText("Old Admin")).toBeNull();
    await userEvent.click(screen.getByRole("checkbox", { name: "Show switched-off admins" }));
    expect(await screen.findByText("Old Admin")).toBeTruthy();
    expect(screen.getByText("Switched off")).toBeTruthy();
  });
});

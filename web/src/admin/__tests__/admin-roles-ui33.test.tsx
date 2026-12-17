import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { SecurityDesk } from "../security/SecurityDesk";
import { AdminFrame } from "../shell/AdminFrame";
import { Can, useCan } from "../shell/useRole";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const ROLES = [
  { key: "full", label: "Full", summary: "Can change everything, including settings and roles.", caps: ["messages", "money", "team", "settings"] },
  { key: "support", label: "Support", summary: "Can message people, resolve complaints, assign riders and poke shops.", caps: ["messages"] },
  { key: "finance", label: "Finance", summary: "Can record bill payments, settle cash and export orders.", caps: ["messages", "money", "export"] },
  { key: "operations", label: "Operations", summary: "Can run the day.", caps: ["operations"] },
  { key: "onboarding", label: "Onboarding", summary: "Can approve.", caps: ["approvals"] },
  { key: "trust", label: "Trust & Safety", summary: "Can hide reviews.", caps: ["trust"] },
  { key: "viewer", label: "Viewer", summary: "Can see everything but change nothing.", caps: [] },
];

let me: Record<string, unknown> = {};
let meCalls = 0;
let changed: unknown[] = [];

beforeEach(() => {
  me = { admin_access: "finance", admin_caps: ["messages", "money", "export"] };
  meCalls = 0;
  changed = [];
  server.use(
    http.get(`${API}/api/auth/me`, () => {
      meCalls += 1;
      return HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana", status: "active", mfa_verified: true, ...me });
    }),
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json({})),
    http.get(`${API}/api/admin/roles`, () => HttpResponse.json(ROLES)),
    http.get(`${API}/api/admin/security`, () => HttpResponse.json({ recovery_codes_left: 8, authenticator_since: "2026-12-01T08:00:00+08:00", recent_sign_ins: [] })),
    http.get(`${API}/api/admin/team`, () =>
      HttpResponse.json([
        { id: 1, is_owner: false, admin_access: "full", name: "Ana Reyes", mobile: "+639171234567", status: "active", authenticator_on: true, last_sign_in: null, you: true },
        { id: 2, is_owner: false, admin_access: "support", name: "Ben Cruz", mobile: "+639181112222", status: "active", authenticator_on: true, last_sign_in: null, you: false },
      ]),
    ),
    http.post(`${API}/api/admin/team/:id/access`, async ({ request }) => {
      changed.push(await request.json());
      return HttpResponse.json({});
    }),
  );
});

function Probe() {
  const money = useCan("money");
  const approvals = useCan("approvals");
  const either = useCan("operations", "approvals");
  return <p>{`money:${money} approvals:${approvals} either:${either}`}</p>;
}

describe("admin roles (UI33-1)", () => {
  it("useCan follows the caps the server sends", async () => {
    renderWithQuery(<Probe />);
    expect(await screen.findByText("money:true approvals:false either:false")).toBeTruthy();
  });

  it("<Can> shows Finance the payment button and hides approvals", async () => {
    renderWithQuery(
      <>
        <Can cap="money"><button>Record payment</button></Can>
        <Can cap="approvals"><button>Approve shop</button></Can>
      </>,
    );
    expect(await screen.findByRole("button", { name: "Record payment" })).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Approve shop" })).toBeNull());
  });

  it("a Viewer can change nothing", async () => {
    me = { admin_access: "viewer", admin_caps: [] };
    renderWithQuery(<><Probe /><Can cap="messages"><button>Send</button></Can></>);
    expect(await screen.findByText("money:false approvals:false either:false")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });

  it("a Full admin can pick any of the seven roles", async () => {
    me = { admin_access: "full", admin_caps: ["messages", "complaints", "dispatch", "operations", "approvals", "money", "trust", "export", "settings", "team"] };
    renderWithQuery(<AdminRoot><SecurityDesk initialTab="team" /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    const select = await within(table).findByRole("combobox", { name: "Role for Ben Cruz" });
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(ROLES.map((r) => r.label));
    await userEvent.selectOptions(select, "finance");
    const confirm = await screen.findByRole("alertdialog", { name: "Change Ben Cruz to Finance?" });
    expect(within(confirm).getByText(/record bill payments, settle cash and export orders/)).toBeTruthy();
    await userEvent.click(within(confirm).getByRole("button", { name: "Change role" }));
    await vi.waitFor(() => expect(changed).toEqual([{ access: "finance" }]));
  });

  it("the note tells each role what it can do", async () => {
    renderWithQuery(<AdminFrame><p>page</p></AdminFrame>);
    expect(await screen.findByText(/Finance access: you can see everything\. Can record bill payments/)).toBeTruthy();
  });

  it("a 403 role_cannot reloads who I am", async () => {
    const { reportRoleChange } = await import("../shell/useRole");
    const { QueryClient } = await import("@tanstack/react-query");
    const client = new QueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    expect(reportRoleChange(client, { status: 403, body: { code: "role_cannot" } })).toBe(true);
    expect(spy).toHaveBeenCalledWith({ queryKey: ["me"] });
    expect(reportRoleChange(client, { status: 403, body: { code: "other" } })).toBe(false);
    void meCalls;
  });
});

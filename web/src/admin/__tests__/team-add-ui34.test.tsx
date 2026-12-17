import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { AdminSetup } from "../sign-in/AdminSetup";
import { TeamDesk } from "../team/TeamDesk";

let search = "token=abc123";
// UI35: after the codes are saved, a full page load into the desk.
const assign = vi.fn();
Object.defineProperty(window, "location", { value: { ...window.location, assign }, writable: true });
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/team",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const ALL = ["messages", "complaints", "dispatch", "operations", "approvals", "money", "trust", "export", "settings", "team"];
const ROLES = [
  { key: "full", label: "Full", summary: "Can change everything.", caps: ALL },
  { key: "finance", label: "Finance", summary: "Can record bill payments.", caps: ["money"] },
  { key: "viewer", label: "Viewer", summary: "Can see everything but change nothing.", caps: [] },
];
let posts: { url: string; body: unknown }[] = [];
let caps = ALL;
const row = (over: Record<string, unknown>) => ({
  id: 1, is_owner: false, admin_access: "full", name: "Ana Reyes", mobile: "+639171234567", status: "active",
  authenticator_on: true, last_sign_in: null, you: true, set_up: true, ...over,
});

beforeEach(() => {
  posts = [];
  caps = ALL;
  search = "token=abc123";
  server.use(
    http.get(`${API}/api/auth/me`, () =>
      HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana", status: "active", mfa_verified: true, admin_access: "full", admin_caps: caps }),
    ),
    http.get(`${API}/api/admin/roles`, () => HttpResponse.json(ROLES)),
    http.get(`${API}/api/admin/team`, () =>
      HttpResponse.json([
        row({}),
        row({ id: 2, name: "Ben Cruz", mobile: "+639181112222", admin_access: "finance", you: false, set_up: false, authenticator_on: false }),
      ]),
    ),
    http.post(`${API}/api/admin/team`, async ({ request }) => {
      const body = await request.json();
      posts.push({ url: "add", body });
      return HttpResponse.json(
        { member: row({ id: 3, name: "Bea Santos", mobile: "+639175550001", you: false, set_up: false }), sent_to: "+639175550001" },
        { status: 201 },
      );
    }),
    http.post(`${API}/api/admin/team/:id/invite`, ({ params }) => {
      posts.push({ url: `invite-${params.id}`, body: null });
      return HttpResponse.json({ sent_to: "+639181112222" });
    }),
    http.post(`${API}/api/admin/team/:id/status`, async ({ params, request }) => {
      posts.push({ url: `status-${params.id}`, body: await request.json() });
      return HttpResponse.json(row({ id: Number(params.id), you: false }));
    }),
    http.post(`${API}/api/admin/setup`, async ({ request }) => {
      const body = (await request.json()) as { token: string; password: string };
      posts.push({ url: "setup", body });
      if (body.token === "old") return HttpResponse.json({ code: "link_expired", detail: "expired" }, { status: 400 });
      return HttpResponse.json({ done: true });
    }),
  );
});

describe("adding an admin (UI34-2)", () => {
  it("name, mobile and role (Viewer by default); a confirm; then sent, with no link shown (UI35)", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: "Add admin" }));
    const dialog = screen.getByRole("dialog", { name: "Add an admin" });
    expect(dialog.className).toContain("sm:max-w-md"); // UI35: a narrow form
    const role = within(dialog).getByLabelText("Role") as HTMLSelectElement;
    await vi.waitFor(() => expect(role.value).toBe("viewer"));
    await user.type(within(dialog).getByLabelText("Name"), "Bea Santos");
    await user.type(within(dialog).getByLabelText("Mobile"), "0917 555 0001");
    await user.selectOptions(role, "finance");
    await user.click(within(dialog).getByRole("button", { name: "Add admin" }));
    // UI35: nothing is created until they confirm.
    const confirm = await screen.findByRole("alertdialog", { name: "Add Bea Santos as Finance?" });
    expect(within(confirm).getByText(/We'll text a setup link to \+63 917 555 0001/)).toBeTruthy();
    expect(posts).toEqual([]);
    await user.click(within(confirm).getByRole("button", { name: "Add and send link" }));
    await vi.waitFor(() => expect(posts).toEqual([{ url: "add", body: { name: "Bea Santos", mobile: "0917 555 0001", access: "finance" } }]));
    expect(await within(dialog).findByText(/The setup link was sent to \+63 917 555 0001/)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: /Copy/ })).toBeNull();
    expect(within(dialog).queryByLabelText("Setup link")).toBeNull();
  });

  it("cancelling the confirm adds nobody (UI35)", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: "Add admin" }));
    const dialog = screen.getByRole("dialog", { name: "Add an admin" });
    await user.type(within(dialog).getByLabelText("Name"), "Bea Santos");
    await user.type(within(dialog).getByLabelText("Mobile"), "09175550001");
    await user.click(within(dialog).getByRole("button", { name: "Add admin" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(posts).toEqual([]);
    expect(within(dialog).getByLabelText("Name")).toBeTruthy();
  });

  it("the form says what's missing before sending", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: "Add admin" }));
    const dialog = screen.getByRole("dialog", { name: "Add an admin" });
    await user.type(within(dialog).getByLabelText("Mobile"), "123");
    await user.click(within(dialog).getByRole("button", { name: "Add admin" }));
    expect(within(dialog).getByText("Enter their name.")).toBeTruthy();
    expect(within(dialog).getByText("Enter an 11-digit mobile number starting with 09.")).toBeTruthy();
    expect(posts).toEqual([]);
  });

  it("only Full admins see Add admin, Switch off and Resend", async () => {
    caps = ["money"];
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    await screen.findByRole("table", { name: "Admin team" });
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Add admin" })).toBeNull());
    expect(screen.queryByRole("button", { name: /Switch off/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Resend setup link/ })).toBeNull();
  });

  it("a row waiting for setup says so and can resend the link", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    const ben = within(table).getAllByRole("row")[2];
    expect(within(ben).getByText("Waiting for setup")).toBeTruthy();
    await user.click(await within(ben).findByRole("button", { name: "Resend setup link to Ben Cruz" }));
    await vi.waitFor(() => expect(posts).toEqual([{ url: "invite-2", body: null }]));
  });

  it("switch off asks first, never on your own row", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><TeamDesk /></AdminRoot>);
    const table = await screen.findByRole("table", { name: "Admin team" });
    const [, mine, ben] = within(table).getAllByRole("row");
    expect(within(mine).queryByRole("button", { name: /Switch off/ })).toBeNull();
    await user.click(await within(ben).findByRole("button", { name: "Switch off Ben Cruz" }));
    const confirm = screen.getByRole("alertdialog", { name: "Switch off Ben Cruz?" });
    await user.click(within(confirm).getByRole("button", { name: "Switch off" }));
    await vi.waitFor(() => expect(posts).toEqual([{ url: "status-2", body: { active: false } }]));
  });
});

describe("setting up from the link in one sitting (UI35)", () => {
  let confirmed = false;
  beforeEach(() => {
    confirmed = false;
    server.use(
      http.post(`${API}/api/admin/setup/start`, async ({ request }) => {
        const body = (await request.json()) as { token: string };
        if (body.token === "old") return HttpResponse.json({ code: "link_expired", detail: "expired" }, { status: 400 });
        return HttpResponse.json(
          confirmed
            ? { name: "Bea Santos", role: "finance", role_label: "Finance", step: "password" }
            : { name: "Bea Santos", role: "finance", role_label: "Finance", step: "authenticator", secret: "JBSWY3DPEHPK3PXP", otpauth_url: "otpauth://totp/Openow?secret=JBSWY3DPEHPK3PXP" },
        );
      }),
      http.post(`${API}/api/admin/setup/authenticator`, async ({ request }) => {
        const body = (await request.json()) as { code: string };
        posts.push({ url: "app", body });
        if (body.code === "000000") return HttpResponse.json({ code: "bad_code", detail: "That code is not right." }, { status: 400 });
        confirmed = true;
        return HttpResponse.json({ ok: true });
      }),
      http.post(`${API}/api/admin/setup`, async ({ request }) => {
        posts.push({ url: "setup", body: await request.json() });
        return HttpResponse.json({ recovery_codes: Array.from({ length: 10 }, (_, i) => `abcd-00${i}`) });
      }),
    );
  });

  it("app, then password, then recovery codes, then the desk", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><AdminSetup /></AdminRoot>);
    expect(await screen.findByText(/Welcome, Bea Santos/)).toBeTruthy();
    expect(screen.getByText("Finance")).toBeTruthy();
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeTruthy();
    await user.type(within(screen.getByRole("group", { name: "Code from the app" })).getByLabelText("Digit 1 of 6"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Step 2 of 3")).toBeTruthy();
    await user.type(screen.getByLabelText("New password"), "a long new admin passphrase");
    await user.type(screen.getByLabelText("New password again"), "a long new admin passphrase");
    await user.click(screen.getByRole("button", { name: "Set password" }));
    expect(await screen.findByText("Step 3 of 3")).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Recovery codes" })).getAllByRole("listitem")).toHaveLength(10);
    expect(posts).toEqual([
      { url: "app", body: { token: "abc123", code: "123456" } },
      { url: "setup", body: { token: "abc123", password: "a long new admin passphrase" } },
    ]);
    await user.click(screen.getByLabelText("I've put them somewhere safe"));
    await user.click(screen.getByRole("button", { name: "I saved them" }));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/admin"));
  });

  it("a wrong code says so and stays on step 1", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><AdminSetup /></AdminRoot>);
    await user.type(within(await screen.findByRole("group", { name: "Code from the app" })).getByLabelText("Digit 1 of 6"), "000000");
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("That code didn't work. Codes change every 30 seconds.")).toBeTruthy();
    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
  });

  it("reopened after the app step, it resumes at the password", async () => {
    confirmed = true;
    renderWithQuery(<AdminRoot><AdminSetup /></AdminRoot>);
    expect(await screen.findByText("Step 2 of 3")).toBeTruthy();
  });

  it("short or different passwords are caught before sending", async () => {
    confirmed = true;
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><AdminSetup /></AdminRoot>);
    await user.type(await screen.findByLabelText("New password"), "short");
    expect(screen.getByText("Too short: use at least 12 characters.")).toBeTruthy();
    await user.clear(screen.getByLabelText("New password"));
    await user.type(screen.getByLabelText("New password"), "a long new admin passphrase");
    await user.type(screen.getByLabelText("New password again"), "something else entirely");
    await user.click(screen.getByRole("button", { name: "Set password" }));
    expect(screen.getByText("The two passwords don't match.")).toBeTruthy();
    expect(posts).toEqual([]);
  });

  it("an old link says to ask for a new one", async () => {
    search = "token=old";
    renderWithQuery(<AdminRoot><AdminSetup /></AdminRoot>);
    expect(await screen.findByText("This link has expired or was already used. Ask a Full admin to send a new one.")).toBeTruthy();
  });

  it("no token in the link", () => {
    search = "";
    renderWithQuery(<AdminRoot><AdminSetup /></AdminRoot>);
    expect(screen.getByText("This setup link is incomplete. Open the link from your text message again.")).toBeTruthy();
  });
});

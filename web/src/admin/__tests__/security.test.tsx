import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { codesText, RecoveryCodesPanel } from "../security/RecoveryCodesPanel";
import { SecurityDesk } from "../security/SecurityDesk";

const CODES = Array.from({ length: 10 }, (_, i) => `abcd-00${String(i).padStart(2, "0")}`);
let posts: { url: string; body: unknown }[] = [];
let alerts = { new_device: true, failed_tries: true };
let owner = false;

function serve(left = 2) {
  server.use(
    http.get(`${API}/api/admin/security`, () =>
      HttpResponse.json({
        recovery_codes_left: left,
        authenticator_since: "2026-12-01T08:00:00+08:00",
        recent_sign_ins: [
          { when: "2026-12-08T08:00:00+08:00", how: "code" },
          { when: "2026-12-07T08:00:00+08:00", how: "recovery" },
        ],
      }),
    ),
    http.get(`${API}/api/admin/security/sessions`, () =>
      HttpResponse.json([
        { id: 1, device: "Chrome on Windows", ip: "203.0.113.x", started: "2026-12-08T08:00:00+08:00", last_seen: "2026-12-10T09:00:00+08:00", current: true },
        { id: 2, device: "Chrome on Android", ip: "198.51.100.x", started: "2026-12-07T08:00:00+08:00", last_seen: "2026-12-09T20:00:00+08:00", current: false },
      ]),
    ),
    http.post(`${API}/api/admin/security/sessions/:id/end`, ({ params }) => {
      posts.push({ url: `end-${params.id}`, body: null });
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/api/admin/security/sessions/end-others`, () => {
      posts.push({ url: "end-others", body: null });
      return HttpResponse.json({ ended: 1 });
    }),
    http.get(`${API}/api/admin/security/history`, ({ request }) => {
      const failed = new URL(request.url).searchParams.get("failed") === "1";
      const rows = [
        { when: "2026-12-10T09:00:00+08:00", ok: true, reason: "", device: "Chrome on Windows", ip: "203.0.113.x" },
        { when: "2026-12-10T08:59:00+08:00", ok: false, reason: "Wrong password", device: "Firefox on Linux", ip: "192.0.2.x" },
      ];
      return HttpResponse.json(failed ? rows.filter((r) => !r.ok) : rows);
    }),
    http.post(`${API}/api/admin/security/password`, async ({ request }) => {
      const body = (await request.json()) as { current: string };
      posts.push({ url: "password", body });
      return body.current === "nope"
        ? HttpResponse.json({ code: "wrong_password", detail: "Your current password is not right." }, { status: 400 })
        : HttpResponse.json({ changed: true });
    }),
    http.get(`${API}/api/admin/security/alerts`, () => HttpResponse.json(alerts)),
    http.put(`${API}/api/admin/security/alerts`, async ({ request }) => {
      alerts = (await request.json()) as typeof alerts;
      posts.push({ url: "alerts", body: alerts });
      return HttpResponse.json(alerts);
    }),
    http.get(`${API}/api/admin/team`, () =>
      HttpResponse.json([
        { id: 1, is_owner: owner, name: "Ana Reyes", mobile: "+639171234567", status: "active", authenticator_on: true, last_sign_in: "2026-12-10T09:00:00+08:00", you: true },
        { id: 2, is_owner: false, name: "", mobile: "+639181112222", status: "active", authenticator_on: false, last_sign_in: null, you: false },
      ]),
    ),
    http.post(`${API}/api/admin/team/:id/reset-authenticator`, async ({ request, params }) => {
      posts.push({ url: `reset-${params.id}`, body: await request.json() });
      return HttpResponse.json({ reset: true });
    }),
    http.post(`${API}/api/admin/security/recovery-codes`, async ({ request }) => {
      const body = (await request.json()) as { code: string };
      posts.push({ url: "codes", body });
      return body.code === "000000" ? HttpResponse.json({ detail: "That code did not work." }, { status: 400 }) : HttpResponse.json({ recovery_codes: CODES });
    }),
    http.post(`${API}/api/admin/security/authenticator`, async ({ request }) => {
      posts.push({ url: "start", body: await request.json() });
      return HttpResponse.json({ secret: "JBSWY3DPEHPK3PXP", otpauth_url: "otpauth://totp/Openow?secret=JBSWY3DPEHPK3PXP" });
    }),
    http.post(`${API}/api/admin/security/authenticator/confirm`, async ({ request }) => {
      posts.push({ url: "confirm", body: await request.json() });
      return HttpResponse.json({ recovery_codes_left: left, authenticator_since: "2026-12-08T09:00:00+08:00", recent_sign_ins: [] });
    }),
  );
}

beforeEach(() => {
  posts = [];
  alerts = { new_device: true, failed_tries: true };
  owner = false;
  serve();
});

const render = (tab?: "overview" | "two-step" | "sessions" | "password" | "history" | "alerts" | "team") =>
  renderWithQuery(<AdminRoot><SecurityDesk initialTab={tab ?? "two-step"} /></AdminRoot>);

describe("security (UI4-11)", () => {
  it("codes left in words, running low in amber, sign-ins with how", async () => {
    const { unmount } = render();
    expect(await screen.findByText("Running low")).toBeTruthy();
    expect(screen.getByText(/of 10 left/).textContent).toBe("2 of 10 left. Make new ones soon.");
    unmount();
    render("history");
    const table = await screen.findByRole("table", { name: "Sign-in history" });
    expect(within(table).getByText("Wrong password")).toBeTruthy();
  });

  it("new codes: a six-digit code, a confirm that old codes stop, then shown once", async () => {
    const user = userEvent.setup();
    render();
    const button = await screen.findByRole("button", { name: "Make new recovery codes" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    await user.type(within(screen.getByRole("group", { name: "Current authenticator code" })).getByLabelText("Digit 1 of 6"), "12a3456");
    await user.click(button);
    const dialog = screen.getByRole("alertdialog", { name: "Make 10 new recovery codes?" });
    expect(within(dialog).getByText("Your 2 old codes stop working right away.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Make new codes" }));
    const panel = await screen.findByRole("list", { name: "Recovery codes" });
    expect(within(panel).getAllByRole("listitem")).toHaveLength(10);
    expect(posts).toEqual([{ url: "codes", body: { code: "123456" } }]);
  });

  it("a wrong code says so", async () => {
    const user = userEvent.setup();
    render();
    await user.type(within(await screen.findByRole("group", { name: "Current authenticator code" })).getByLabelText("Digit 1 of 6"), "000000");
    await user.click(screen.getByRole("button", { name: "Make new recovery codes" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Make new codes" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That code did not work.");
  });

  it("new authenticator: current code, then the QR and key, then the new code", async () => {
    const user = userEvent.setup();
    render();
    await user.type(within(await screen.findByRole("group", { name: "Code from your current app" })).getByLabelText("Digit 1 of 6"), "111111");
    await user.click(screen.getByRole("button", { name: "Set up a new authenticator app" }));
    expect(await screen.findByText("JBSWY3DPEHPK3PXP")).toBeTruthy();
    await user.type(within(screen.getByRole("group", { name: "Code from the new app" })).getByLabelText("Digit 1 of 6"), "222222");
    await user.click(screen.getByRole("button", { name: "Switch to the new app" }));
    expect(await screen.findByText("The new authenticator app is on. The old one no longer works.")).toBeTruthy();
    expect(posts).toEqual([
      { url: "start", body: { code: "111111" } },
      { url: "confirm", body: { code: "222222" } },
    ]);
  });

  it("security down: a retry", async () => {
    server.use(http.get(`${API}/api/admin/security`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("Security could not be loaded.", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("security sections (UI8-6)", () => {
  it("opens on an overview checklist: what is fine and what needs doing", async () => {
    render("overview");
    const list = await screen.findByRole("list", { name: "Security checklist" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-state"))).toEqual(["ok", "todo", "ok", "ok"]);
    expect(items[0].textContent).toContain("Authenticator app is on");
    expect(items[1].textContent).toContain("Only 2 recovery codes left");
    expect(within(items[1]).getByRole("button", { name: "Make new codes" })).toBeTruthy();
    expect(items[2].textContent).toContain("Last sign-in");
    expect(await within(list).findByText("Signed in on 2 devices")).toBeTruthy();
  });

  it("tabs switch between overview, two-step sign-in and history", async () => {
    const user = userEvent.setup();
    render("overview");
    const tabs = await screen.findByRole("tablist", { name: "Security" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Overview", "Two-step sign-in", "Sessions", "Password", "Sign-in history", "Alerts", "Admin team"]);
    await user.click(within(tabs).getByRole("tab", { name: "Two-step sign-in" }));
    expect(screen.getByRole("heading", { name: "Recovery codes" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Authenticator app" })).toBeTruthy();
    await user.click(within(tabs).getByRole("tab", { name: "Sign-in history" }));
    expect(screen.getByRole("table", { name: "Sign-in history" })).toBeTruthy();
  });

  it("the checklist's action jumps to the right section", async () => {
    const user = userEvent.setup();
    render("overview");
    await user.click(await screen.findByRole("button", { name: "Make new codes" }));
    expect(await screen.findByRole("heading", { name: "Recovery codes" })).toBeTruthy();
  });
});

describe("sessions, history and password (UI8-7)", () => {
  it("sessions: this device marked, sign out another, or everywhere else", async () => {
    const user = userEvent.setup();
    render("sessions");
    const list = await screen.findByRole("list", { name: "Signed-in devices" });
    const [mine, other] = within(list).getAllByRole("listitem");
    expect(within(mine).getByText("This device")).toBeTruthy();
    expect(within(mine).queryByRole("button", { name: /Sign out/ })).toBeNull();
    await user.click(within(other).getByRole("button", { name: "Sign out Chrome on Android" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sign out" }));
    await user.click(screen.getByRole("button", { name: "Sign out everywhere else" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sign out the others" }));
    await vi.waitFor(() => expect(posts.map((p) => p.url)).toEqual(["end-2", "end-others"]));
  });

  it("history: devices, failures in red, and a failed-only filter", async () => {
    const user = userEvent.setup();
    render("history");
    const table = await screen.findByRole("table", { name: "Sign-in history" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("Wrong password").className).toContain("text-ad-red");
    expect(within(table).getByText("Firefox on Linux")).toBeTruthy();
    await user.click(screen.getByRole("checkbox", { name: "Only failed sign-ins" }));
    await vi.waitFor(() => expect(within(screen.getByRole("table", { name: "Sign-in history" })).getAllByRole("row")).toHaveLength(2));
  });

  it("password: current, new twice with a strength hint, the authenticator code", async () => {
    const user = userEvent.setup();
    render("password");
    const form = await screen.findByRole("form", { name: "Change password" });
    await user.type(within(form).getByLabelText("Current password"), "nope");
    await user.type(within(form).getByLabelText("New password"), "short");
    expect(within(form).getByText("Too short: use at least 12 characters.")).toBeTruthy();
    await user.clear(within(form).getByLabelText("New password"));
    await user.type(within(form).getByLabelText("New password"), "a much longer new passphrase");
    await user.type(within(form).getByLabelText("New password again"), "a much longer new passphrase");
    await user.type(within(within(form).getByRole("group", { name: "Authenticator code" })).getByLabelText("Digit 1 of 6"), "123456");
    await user.click(within(form).getByRole("button", { name: "Change password" }));
    expect(await within(form).findByText("Your current password is not right.")).toBeTruthy();
    await user.clear(within(form).getByLabelText("Current password"));
    await user.type(within(form).getByLabelText("Current password"), "old one");
    await user.click(within(form).getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Password changed. Your other devices were signed out.")).toBeTruthy();
  });
});

describe("alerts and admin team (UI8-8)", () => {
  it("alerts: two switches, on by default, saved when flipped", async () => {
    const user = userEvent.setup();
    render("alerts");
    const device = await screen.findByRole("switch", { name: /New device signs in/ });
    expect((device as HTMLInputElement).checked).toBe(true);
    await user.click(device);
    await vi.waitFor(() => expect(posts).toEqual([{ url: "alerts", body: { new_device: false, failed_tries: true } }]));
    expect(screen.getByText(/old number always gets a text/)).toBeTruthy();
  });

  it("admin team: who has access, you marked, missing authenticator in amber", async () => {
    render("team");
    const table = await screen.findByRole("table", { name: "Admin team" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("You")).toBeTruthy();
    expect(within(rows[0]).getByText("On")).toBeTruthy();
    expect(within(rows[1]).getByText("No name yet")).toBeTruthy();
    expect(within(rows[1]).getByText("Not set up").className).toContain("text-ad-amber-ink");
    expect(within(rows[1]).getByText("Never")).toBeTruthy();
  });
});

describe("owner reset (UI10-7)", () => {
  it("only owners see Reset, never on their own row", async () => {
    const { unmount } = render("team");
    await screen.findByRole("table", { name: "Admin team" });
    expect(screen.queryByRole("button", { name: /Reset authenticator/ })).toBeNull();
    unmount();
    owner = true;
    render("team");
    const table = await screen.findByRole("table", { name: "Admin team" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Owner")).toBeTruthy();
    expect(within(rows[0]).queryByRole("button", { name: /Reset/ })).toBeNull();
    expect(within(rows[1]).getByRole("button", { name: "Reset authenticator for +63 918 111 2222" })).toBeTruthy();
  });

  it("reset needs a reason, RESET typed and your own code", async () => {
    owner = true;
    const user = userEvent.setup();
    render("team");
    await user.click(await screen.findByRole("button", { name: /Reset authenticator for/ }));
    const drawer = screen.getByRole("dialog", { name: "Reset authenticator" });
    const go = within(drawer).getByRole("button", { name: "Reset authenticator" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    await user.type(within(drawer).getByLabelText("Reason"), "Lost phone");
    await user.type(within(drawer).getByLabelText("Type RESET to confirm"), "RESET");
    await user.type(within(within(drawer).getByRole("group", { name: "Your authenticator code" })).getByLabelText("Digit 1 of 6"), "123456");
    await user.click(go);
    await vi.waitFor(() => expect(posts).toEqual([{ url: "reset-2", body: { reason: "Lost phone", confirm: "RESET", code: "123456" } }]));
  });
});

describe("recovery codes panel (UI4-11)", () => {
  it("Done waits until they say the codes are saved; download holds every code", async () => {
    const user = userEvent.setup();
    let done = 0;
    renderWithQuery(<AdminRoot><RecoveryCodesPanel codes={CODES} onDone={() => (done += 1)} /></AdminRoot>);
    const finish = screen.getByRole("button", { name: "I saved them" }) as HTMLButtonElement;
    expect(finish.disabled).toBe(true);
    expect(decodeURIComponent(screen.getByRole("link", { name: "Download .txt" }).getAttribute("href")!)).toContain(CODES[9]);
    await user.click(screen.getByLabelText("I've put them somewhere safe"));
    await user.click(finish);
    expect(done).toBe(1);
    expect(codesText(["a"])).toBe("Openow admin recovery codes. Each works once.\n\na\n");
  });
});

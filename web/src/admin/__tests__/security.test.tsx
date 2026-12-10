import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { codesText, RecoveryCodesPanel } from "../security/RecoveryCodesPanel";
import { SecurityDesk } from "../security/SecurityDesk";

const CODES = Array.from({ length: 10 }, (_, i) => `abcd-00${String(i).padStart(2, "0")}`);
let posts: { url: string; body: unknown }[] = [];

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
  serve();
});

const render = (tab?: "overview" | "two-step" | "history") =>
  renderWithQuery(<AdminRoot><SecurityDesk initialTab={tab ?? "two-step"} /></AdminRoot>);

describe("security (UI4-11)", () => {
  it("codes left in words, running low in amber, sign-ins with how", async () => {
    const { unmount } = render();
    expect(await screen.findByText("Running low")).toBeTruthy();
    expect(screen.getByText(/of 10 left/).textContent).toBe("2 of 10 left. Make new ones soon.");
    unmount();
    render("history");
    const table = await screen.findByRole("table", { name: "Sign-in history" });
    expect(within(table).getByText("Recovery code").className).toContain("text-ad-amber-ink");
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
    expect(items.map((li) => li.getAttribute("data-state"))).toEqual(["ok", "todo", "ok"]);
    expect(items[0].textContent).toContain("Authenticator app is on");
    expect(items[1].textContent).toContain("Only 2 recovery codes left");
    expect(within(items[1]).getByRole("button", { name: "Make new codes" })).toBeTruthy();
    expect(items[2].textContent).toContain("Last sign-in");
  });

  it("tabs switch between overview, two-step sign-in and history", async () => {
    const user = userEvent.setup();
    render("overview");
    const tabs = await screen.findByRole("tablist", { name: "Security" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Overview", "Two-step sign-in", "Sign-in history"]);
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

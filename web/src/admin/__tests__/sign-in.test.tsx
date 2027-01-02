import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { layout } from "../sign-in/AreaPlan";
import { AdminSignIn, safeNext } from "../sign-in/AdminSignIn";

const replace = vi.fn();
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/login",
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "", status: "active" };
const AREAS = [
  { id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00" },
  { id: 2, name: "Numancia", province: "Aklan", lat: 11.72, lng: 122.33, radius_km: "3.00" },
  { id: 3, name: "Paused town", province: "Aklan", lat: 11.6, lng: 122.4, radius_km: "3.00", paused: true },
];
let logins = 0;

beforeEach(() => {
  replace.mockReset();
  nav.search = "";
  logins = 0;
  server.use(http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)));
});

function render() {
  return renderWithQuery(
    <AdminRoot>
      <AdminSignIn />
    </AdminRoot>,
  );
}

async function password(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Mobile number"), "09171234567");
  await user.type(screen.getByLabelText("Password"), "secret pass");
  await user.click(screen.getByRole("button", { name: "Continue" }));
}

describe("admin sign-in (UI4-1)", () => {
  it("is inside the admin scope, with password-manager friendly fields", () => {
    const { container } = render();
    expect(container.querySelector("[data-admin]")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to the desk" })).toBeTruthy();
    expect(screen.getByLabelText("Mobile number").getAttribute("autocomplete")).toBe("username");
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("current-password");
  });

  it("shows the password on request", async () => {
    const user = userEvent.setup();
    render();
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("password");
    await user.click(screen.getByLabelText("Show password"));
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("text");
  });

  it("UI87-4: the town photo fills the page; the desk's name top-left; the form card anchored bottom-left", () => {
    render();
    const main = screen.getByRole("main");
    expect(main.className).toMatch(/min-h-dvh/);
    expect(main.querySelector("[data-login-photo]")!.className).toContain("m-photo");
    expect(within(main).getByText("The Openow desk")).toBeTruthy();
    const card = main.querySelector("[data-card]")!;
    expect(card.className).toMatch(/lg:max-w-\[28rem\]/);
    expect(card.parentElement!.className).toMatch(/lg:items-end/);
    expect(within(card as HTMLElement).getByRole("img", { name: "Openow" })).toBeTruthy();
    expect(within(card as HTMLElement).getByLabelText("Mobile number")).toBeTruthy();
    expect(within(card as HTMLElement).getByRole("heading", { level: 1, name: "Sign in to the desk" })).toBeTruthy();
  });

  it("UI45-3: a white page with a Light and Dark switch", async () => {
    const user = userEvent.setup();
    const { container } = render();
    const main = screen.getByRole("main");
    // UI76: the page is a town photo under a scrim; the card carries the surface.
    expect(main.querySelector("[data-login-scrim]")).toBeTruthy();
    expect(main.className).not.toContain("bg-ad-bar");
    // UI45-4: no grid of squares behind the card.
    expect(main.innerHTML).not.toMatch(/bg-\[size:48px_48px\]/);
    const theme = screen.getByRole("radiogroup", { name: "Theme" });
    await user.click(within(theme).getByRole("radio", { name: "Dark" }));
    expect(container.querySelector("[data-admin]")!.getAttribute("data-theme")).toBe("dark");
    expect(within(theme).getByRole("radio", { name: "Dark" }).getAttribute("aria-checked")).toBe("true");
    await user.click(within(theme).getByRole("radio", { name: "Light" }));
    expect(container.querySelector("[data-admin]")!.getAttribute("data-theme")).toBe("light");
  });

  it("UI47-1: no step labels; the heading says the step; success shows Signed in, then the desk opens", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () => HttpResponse.json({ next: "code" })),
      http.post(`${API}/api/admin/mfa/verify`, () => HttpResponse.json({ ...ADMIN, mfa_verified: true, recovery_codes_left: 8 })),
    );
    const user = userEvent.setup();
    render();
    expect(screen.queryByRole("list", { name: "Sign-in steps" })).toBeNull();
    expect(screen.queryByText("Authenticator code")).toBeNull();
    await password(user);
    await screen.findByRole("heading", { name: "Enter your authenticator code" });
    expect(screen.queryByRole("list", { name: "Sign-in steps" })).toBeNull();
    await user.type(screen.getByLabelText("Digit 1 of 6"), "123456");
    const done = await screen.findByRole("status", { name: "Signed in" });
    expect(done.querySelector("[data-success-check]")).toBeTruthy();
    // The check shows first; the desk opens a moment later.
    expect(replace).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });

  it("UI46-1: signing in shows a spinner and says so; the code boxes are centred", async () => {
    let release: () => void = () => undefined;
    server.use(
      http.post(
        `${API}/api/admin/login`,
        () =>
          new Promise<Response>((resolve) => {
            release = () => resolve(HttpResponse.json({ next: "code" }));
          }),
      ),
    );
    const user = userEvent.setup();
    render();
    await password(user);
    const busy = await screen.findByRole("button", { name: /Signing in/ });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(busy.querySelector("[data-spinner]")).toBeTruthy();
    release();
    const group = await screen.findByRole("group", { name: "6-digit code from your authenticator app" });
    expect(group.className).toMatch(/justify-items-center/);
  });

  it("UI45-1: the eye button inside the field shows and hides the password", async () => {
    const user = userEvent.setup();
    render();
    const eye = screen.getByRole("button", { name: "Show password" });
    expect(eye.getAttribute("aria-pressed")).toBe("false");
    await user.click(eye);
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("one message for a wrong number or password (no hint which)", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () => HttpResponse.json({ code: "bad_credentials", detail: "No admin with that number." }, { status: 400 })),
    );
    const user = userEvent.setup();
    render();
    await password(user);
    expect((await screen.findByRole("alert")).textContent).toBe("Mobile number or password is wrong.");
  });

  it("says to wait after too many tries, and when Openow can't be reached", async () => {
    server.use(http.post(`${API}/api/admin/login`, () => HttpResponse.json({ code: "too_many_attempts" }, { status: 429 })));
    const user = userEvent.setup();
    render();
    await password(user);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too many tries/);
    server.use(http.post(`${API}/api/admin/login`, () => HttpResponse.json({}, { status: 503 })));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Can't reach Openow/);
  });

  it("sends once on a double click", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, async () => {
        logins += 1;
        await new Promise((resolve) => setTimeout(resolve, 50));
        return HttpResponse.json({ next: "code" });
      }),
    );
    const user = userEvent.setup();
    render();
    await user.type(screen.getByLabelText("Mobile number"), "09171234567");
    await user.type(screen.getByLabelText("Password"), "secret pass");
    await user.dblClick(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("group", { name: "6-digit code from your authenticator app" });
    expect(logins).toBe(1);
  });

  it("then the code, then back to ?next=", async () => {
    nav.search = "next=/admin/orders?open=order-41";
    server.use(
      http.post(`${API}/api/admin/login`, () => HttpResponse.json({ next: "code" })),
      http.post(`${API}/api/admin/mfa/verify`, () => HttpResponse.json({ ...ADMIN, mfa_verified: true, recovery_codes_left: 8 })),
    );
    const user = userEvent.setup();
    render();
    await password(user);
    expect(await screen.findByRole("heading", { level: 1, name: "Enter your authenticator code" })).toBeTruthy();
    const group = screen.getByRole("group", { name: "6-digit code from your authenticator app" });
    const boxes = within(group).getAllByRole("textbox") as HTMLInputElement[];
    expect(boxes).toHaveLength(6);
    expect(boxes[0].getAttribute("autocomplete")).toBe("one-time-code");
    await user.type(boxes[0], "12ab3456");
    expect(boxes.map((b) => b.value).join("")).toBe("123456");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/orders?open=order-41"));
  });

  it("a wrong code says codes change; a recovery code can be used instead", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () => HttpResponse.json({ next: "code" })),
      http.post(`${API}/api/admin/mfa/verify`, () => HttpResponse.json({ code: "bad_code" }, { status: 400 })),
      http.post(`${API}/api/admin/mfa/recovery`, () => HttpResponse.json({ ...ADMIN, mfa_verified: true, recovery_codes_left: 2 })),
    );
    const user = userEvent.setup();
    render();
    await password(user);
    await user.type(await screen.findByLabelText("Digit 1 of 6"), "000000");
    expect((await screen.findByRole("alert")).textContent).toBe("That code didn't work. Codes change every 30 seconds.");
    await user.click(screen.getByRole("button", { name: "Use a recovery code instead" }));
    await user.type(screen.getByLabelText("Recovery code"), "abcd-0001");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Only 2 recovery codes left/);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(replace).toHaveBeenCalledWith("/admin");
  });

  it("first time: shows the setup key", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () =>
        HttpResponse.json({ next: "enrol", secret: "JBSWY3DPEHPK3PXP", otpauth_url: "otpauth://totp/Openow?secret=JBSWY3DPEHPK3PXP" }),
      ),
    );
    const user = userEvent.setup();
    render();
    await password(user);
    expect(await screen.findByRole("heading", { name: "Set up your authenticator app" })).toBeTruthy();
    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add to my authenticator app" }).getAttribute("href")).toContain("otpauth://");
    expect(screen.queryByRole("button", { name: "Use a recovery code instead" })).toBeNull();
  });
});

describe("helpers (UI4-1)", () => {
  it.each([
    [null, "/admin"],
    ["/admin/money", "/admin/money"],
    ["/admin?open=order-1", "/admin?open=order-1"],
    ["/admin/login", "/admin"],
    ["https://evil.example/admin", "/admin"],
    ["//evil.example/admin", "/admin"],
    ["/adminx", "/admin"],
    ["/cart", "/admin"],
  ])("safeNext(%s) is %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });

  it("the plan keeps every circle inside the square", () => {
    const spots = layout([
      { id: 1, name: "A", lat: 11.7, lng: 122.37, km: 5 },
      { id: 2, name: "B", lat: 11.9, lng: 122.0, km: 8 },
    ]);
    for (const s of spots) {
      expect(s.x - s.r).toBeGreaterThanOrEqual(0);
      expect(s.x + s.r).toBeLessThanOrEqual(480);
      expect(s.y - s.r).toBeGreaterThanOrEqual(0);
      expect(s.y + s.r).toBeLessThanOrEqual(480);
    }
    expect(spots[0].y).toBeGreaterThan(spots[1].y); // north is up
    expect(layout([])).toEqual([]);
  });
});

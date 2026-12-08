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

  it("draws only the public, running areas", async () => {
    render();
    const plan = await screen.findByRole("img", { name: /Openow service areas/ });
    expect(plan.getAttribute("aria-label")).toBe("Openow service areas: Kalibo, Numancia");
    expect(within(screen.getByRole("complementary", { name: "Where Openow delivers" })).getByText("Delivering in Kalibo, Numancia.")).toBeTruthy();
  });

  it("still works when the areas can't load", async () => {
    server.use(http.get(`${API}/api/areas`, () => HttpResponse.json({}, { status: 500 })));
    render();
    expect(await screen.findByText("Delivering across Aklan.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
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
    await screen.findByLabelText("6-digit code from your authenticator app");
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
    const code = screen.getByLabelText("6-digit code from your authenticator app");
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    await user.type(code, "12ab3456");
    expect((code as HTMLInputElement).value).toBe("123456");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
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
    await user.type(await screen.findByLabelText("6-digit code from your authenticator app"), "000000");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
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

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminGate } from "../AdminGate";
import { AdminLogin } from "../AdminLogin";


const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/login",
  useRouter: () => ({ replace }),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "", status: "active" };
let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posts = [];
  replace.mockReset();
});

function serveLogin(step: Record<string, string>) {
  server.use(
    http.post(`${API}/api/admin/login`, async ({ request }) => {
      posts.push({ url: "login", body: await request.json() });
      return HttpResponse.json(step);
    }),
    http.post(`${API}/api/admin/mfa/verify`, async ({ request }) => {
      posts.push({ url: "verify", body: await request.json() });
      return HttpResponse.json({ ...ADMIN, mfa_verified: true });
    }),
  );
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Mobile number"), "09171234567");
  await user.type(screen.getByLabelText("Password"), "secret pass");
  await user.click(screen.getByRole("button", { name: "Continue" }));
}

describe("Admin login (S2-01.2)", () => {
  it("asks for the password, then the authenticator code", async () => {
    serveLogin({ next: "code" });
    const user = userEvent.setup();
    renderWithQuery(<AdminLogin />);

    await signIn(user);
    await user.type(await screen.findByLabelText("6-digit code from your authenticator app"), "123456");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
    expect(posts).toEqual([
      { url: "login", body: { mobile: "09171234567", password: "secret pass" } },
      { url: "verify", body: { code: "123456" } },
    ]);
  });

  it("sets up the authenticator on the first sign-in", async () => {
    serveLogin({ next: "enrol", secret: "JBSWY3DPEHPK3PXP", otpauth_url: "otpauth://totp/Openow:%2B639171234567?secret=JBSWY3DPEHPK3PXP" });
    const user = userEvent.setup();
    renderWithQuery(<AdminLogin />);

    await signIn(user);

    expect(await screen.findByText("JBSWY3DPEHPK3PXP")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add to my authenticator app" }).getAttribute("href")).toContain(
      "otpauth://totp/",
    );
    expect(screen.getByLabelText("6-digit code from your authenticator app")).toBeTruthy();
  });

  it("A1: shows the setup link as a QR code made on the page, with the key still shown", async () => {
    const url = "otpauth://totp/Openow:%2B639171234567?secret=JBSWY3DPEHPK3PXP";
    serveLogin({ next: "enrol", secret: "JBSWY3DPEHPK3PXP", otpauth_url: url });
    const user = userEvent.setup();
    renderWithQuery(<AdminLogin />);

    await signIn(user);

    const qr = await screen.findByRole("img", { name: "QR code for your authenticator app" });
    const { default: QRCode } = await import("qrcode");
    const expected = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    expect(decodeURIComponent((qr.getAttribute("src") ?? "").replace("data:image/svg+xml;charset=utf-8,", ""))).toBe(
      expected,
    );
    expect(screen.getByText("JBSWY3DPEHPK3PXP")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add to my authenticator app" })).toBeTruthy();
  });

  it("shows the refusal", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () =>
        HttpResponse.json({ code: "refused", detail: "Wrong number or password." }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<AdminLogin />);

    await signIn(user);

    expect(await screen.findByText("Wrong number or password.")).toBeTruthy();
  });
});

describe("AdminGate with an unverified admin session", () => {
  it("sends the admin to the password and authenticator sign-in", async () => {
    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({ ...ADMIN, mfa_verified: false })));
    renderWithQuery(<AdminGate>{() => <p>Secret</p>}</AdminGate>);

    const link = await screen.findByRole("link", { name: "Admin sign-in" });
    expect(link.getAttribute("href")).toBe("/admin/login");
    expect(screen.queryByText("Secret")).toBeNull();
  });
});

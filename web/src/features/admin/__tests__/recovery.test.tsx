import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminLogin } from "../AdminLogin";
import { SecurityScreen } from "../SecurityScreen";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/login",
  useRouter: () => ({ replace, push: replace }),
}));

const ADMIN = { role: "admin", mobile: "+639171234567", name: "", status: "active", mfa_verified: true };
const CODES = Array.from({ length: 10 }, (_, i) => `abcd-${String(i).padStart(4, "0")}`);
let posts: { url: string; body: unknown }[] = [];

beforeEach(() => {
  posts = [];
  replace.mockReset();
});

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Mobile number"), "09171234567");
  await user.type(screen.getByLabelText("Password"), "secret pass");
  await user.click(screen.getByRole("button", { name: "Continue" }));
}

describe("Recovery codes (A2)", () => {
  it("shows the ten codes once after enrolment, with copy and download", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () =>
        HttpResponse.json({ next: "enrol", secret: "JBSWY3DPEHPK3PXP", otpauth_url: "otpauth://totp/x?secret=JBSWY3DPEHPK3PXP" }),
      ),
      http.post(`${API}/api/admin/mfa/verify`, () =>
        HttpResponse.json({ ...ADMIN, recovery_codes: CODES, recovery_codes_left: 10 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<AdminLogin />);
    await signIn(user);
    await user.type(await screen.findByLabelText("6-digit code from your authenticator app"), "123456");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Save your recovery codes" })).toBeTruthy();
    for (const code of CODES) expect(screen.getByText(code)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy codes" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download .txt" }).getAttribute("download")).toBe(
      "openow-recovery-codes.txt",
    );
    expect(replace).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "I saved them" }));
    expect(replace).toHaveBeenCalledWith("/admin");
  });

  it("signs in with a recovery code instead", async () => {
    server.use(
      http.post(`${API}/api/admin/login`, () => HttpResponse.json({ next: "code" })),
      http.post(`${API}/api/admin/mfa/recovery`, async ({ request }) => {
        posts.push({ url: "recovery", body: await request.json() });
        return HttpResponse.json({ ...ADMIN, recovery_codes_left: 2 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<AdminLogin />);
    await signIn(user);

    await user.click(await screen.findByRole("button", { name: "Use a recovery code instead" }));
    await user.type(screen.getByLabelText("Recovery code"), "abcd-0001");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(posts).toEqual([{ url: "recovery", body: { code: "abcd-0001" } }]));
    expect(await screen.findByText(/Only 2 recovery codes left/)).toBeTruthy();
  });
});

describe("Security page (A2)", () => {
  it("shows codes left and recent sign-ins, and regenerates codes with the current code", async () => {
    server.use(
      http.get(`${API}/api/admin/security`, () =>
        HttpResponse.json({
          recovery_codes_left: 3,
          authenticator_since: "2026-12-01T08:00:00+08:00",
          recent_sign_ins: [{ when: "2026-12-06T09:00:00+08:00", how: "authenticator" }],
        }),
      ),
      http.post(`${API}/api/admin/security/recovery-codes`, async ({ request }) => {
        posts.push({ url: "regenerate", body: await request.json() });
        return HttpResponse.json({ recovery_codes: CODES });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<SecurityScreen />);

    expect(await screen.findByText(/3 recovery codes left/)).toBeTruthy();
    expect(screen.getByText(/Authenticator app/)).toBeTruthy();
    await user.type(screen.getByLabelText("Current authenticator code (new codes)"), "123456");
    await user.click(screen.getByRole("button", { name: "Make new recovery codes" }));

    expect(await screen.findByText(CODES[0])).toBeTruthy();
    expect(posts).toEqual([{ url: "regenerate", body: { code: "123456" } }]);
  });
});

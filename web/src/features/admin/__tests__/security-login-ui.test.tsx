import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { AdminShell } from "@/features/shell/AdminShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminLogin } from "../AdminLogin";
import { SecurityScreen } from "../SecurityScreen";

const nav = vi.hoisted(() => ({ pathname: "/admin/login" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("Admin sign-in (UI3-10)", () => {
  it("is its own page: no console sidebar, a main landmark, and the step it is on", () => {
    nav.pathname = "/admin/login";
    renderWithQuery(
      <AdminShell>
        <AdminLogin />
      </AdminShell>,
    );
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "Admin sign-in" })).toBeTruthy();
    expect(within(main).getByText("Step 1 of 2: password")).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "About the admin console" })).toBeTruthy();
  });
});

describe("Security (UI3-10)", () => {
  it("has a page header and status cards", async () => {
    server.use(
      http.get(`${API}/api/admin/security`, () =>
        HttpResponse.json({
          recovery_codes_left: 2,
          authenticator_since: "2026-12-01T08:00:00+08:00",
          recent_sign_ins: [
            { when: "2026-12-06T09:00:00+08:00", how: "authenticator" },
            { when: "2026-12-05T09:00:00+08:00", how: "recovery" },
          ],
        }),
      ),
    );
    renderWithQuery(<SecurityScreen />);
    expect(await screen.findByRole("heading", { level: 1, name: "Security" })).toBeTruthy();
    const codes = screen.getByRole("region", { name: "Recovery codes" });
    expect(within(codes).getByText("2 of 10")).toBeTruthy();
    expect(within(codes).getByText("Running low")).toBeTruthy();
    const app = screen.getByRole("region", { name: "Authenticator app" });
    expect(within(app).getByText("On")).toBeTruthy();
    const list = screen.getByRole("list", { name: "Recent sign-ins" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("Recovery code")).toBeTruthy();
  });
});

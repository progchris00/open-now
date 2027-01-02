import { screen } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { AppShell } from "@/features/shell/AppShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

describe("UI74 no navigation flash on refresh", () => {
  it("shows no sidebar or tab bar while the session is still loading", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, async () => {
        await delay("infinite");
        return HttpResponse.json({});
      }),
    );
    renderWithQuery(<AppShell role="rider">page</AppShell>);
    expect(await screen.findByText("page")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

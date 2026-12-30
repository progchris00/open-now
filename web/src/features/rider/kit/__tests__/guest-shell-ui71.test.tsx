import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { AppShell } from "@/features/shell/AppShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

describe("UI71 signed out: no rider navigation", () => {
  it("hides the sidebar, the tab bar and the bell for a guest", async () => {
    server.use(
      http.get(`${API}/api/auth/me`, () => HttpResponse.json({ code: "not_authenticated", detail: "x" }, { status: 401 })),
      http.get(`${API}/api/rider/me`, () => HttpResponse.json({ code: "not_authenticated", detail: "x" }, { status: 401 })),
    );
    renderWithQuery(<AppShell role="rider">welcome</AppShell>);
    expect(await screen.findByText("welcome")).toBeTruthy();
    await vi.waitFor(() => expect(document.querySelector("[data-guest]")).toBeTruthy());
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getAllByRole("img", { name: "Openow" }).length).toBeGreaterThan(0);
  });
});

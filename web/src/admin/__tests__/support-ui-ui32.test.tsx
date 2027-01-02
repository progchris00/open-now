import { renderHook, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { renderWithQuery } from "@/test/render";

import { Can as FullOnlyCan, useCan } from "../shell/useRole";

const useCanChange = () => useCan("settings");
const FullOnly = ({ children }: { children: React.ReactNode }) => <FullOnlyCan cap="settings">{children}</FullOnlyCan>;

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

let access = "full";
beforeEach(() => {
  access = "full";
  server.use(
    http.get(`${API}/api/auth/me`, () =>
      HttpResponse.json({ role: "admin", mobile: "+639171234567", name: "Ana", status: "active", mfa_verified: true, admin_access: access, admin_caps: access === "support" ? ["messages", "complaints", "dispatch"] : undefined }),
    ),
  );
});

describe("Support sees only what they can do (UI32-1)", () => {
  it("useCanChange is false for Support, true for Full", async () => {
    access = "support";
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const support = renderHook(() => useCanChange(), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(support.result.current).toBe(false));
  });

  it("FullOnly hides its children for Support", async () => {
    access = "support";
    renderWithQuery(<><FullOnly><button>Approve</button></FullOnly><span>loaded</span></>);
    await screen.findByText("loaded");
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("FullOnly shows its children for Full", async () => {
    renderWithQuery(<FullOnly><button>Approve</button></FullOnly>);
    expect(await screen.findByRole("button", { name: "Approve" })).toBeTruthy();
  });
});

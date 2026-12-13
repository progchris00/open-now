import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { NAV } from "@/features/shell/nav";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SupportIcon } from "../SupportIcon";

vi.mock("next/navigation", () => ({ usePathname: () => "/merchant/orders" }));

const me = (role: string) => http.get(`${API}/api/auth/me`, () => HttpResponse.json({ id: 1, role, mobile: "+639170000000" }));

describe("Openow support in the top bar (UI18-2)", () => {
  it("leaves the merchant and rider menus", () => {
    expect(NAV.merchant.some((i) => i.href === "/merchant/support")).toBe(false);
    expect(NAV.rider.some((i) => i.href === "/rider/support")).toBe(false);
  });

  it("merchant: links to support with the unread count", async () => {
    server.use(me("merchant"), http.get(`${API}/api/support-chat/unread`, () => HttpResponse.json({ unread: 3 })));
    renderWithQuery(<SupportIcon />);
    const link = await screen.findByRole("link", { name: "Openow support, 3 unread" });
    expect(link.getAttribute("href")).toBe("/merchant/support");
  });

  it("rider: no badge at zero", async () => {
    server.use(me("rider"), http.get(`${API}/api/support-chat/unread`, () => HttpResponse.json({ unread: 0 })));
    renderWithQuery(<SupportIcon />);
    const link = await screen.findByRole("link", { name: "Openow support" });
    expect(link.getAttribute("href")).toBe("/rider/support");
  });

  it("customers don't see it", async () => {
    server.use(me("customer"));
    const { container } = renderWithQuery(<SupportIcon />);
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector("a")).toBeNull();
  });
});

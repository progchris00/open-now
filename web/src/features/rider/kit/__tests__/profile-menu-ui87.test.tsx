import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AppShell } from "@/features/shell/AppShell";
import { RiderAvatar } from "../RiderAvatar";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => router }));

let riderMe: Record<string, unknown>;
let loggedOut = 0;

beforeEach(() => {
  router.replace.mockReset();
  loggedOut = 0;
  riderMe = { id: 1, name: "Juan Cruz", online: false, area_name: "Kalibo", status: "approved", cash_alert: "2000.00", has_selfie: true };
  server.use(
    http.get(`${API}/api/rider/me`, () => HttpResponse.json(riderMe)),
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639171234567", name: "Juan Cruz", status: "active" })),
    http.post(`${API}/api/auth/logout`, () => {
      loggedOut += 1;
      return HttpResponse.json({});
    }),
  );
});

describe("UI87-7: the rider's avatar is an account menu", () => {
  it("opens a menu with the name and mobile, Me and Sign out; Escape closes it and focus returns", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    const trigger = await screen.findByRole("button", { name: "Your account (Juan Cruz)" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("menu", { name: "Your account" });
    expect(menu.textContent).toContain("Juan Cruz");
    expect(menu.textContent).toContain("+63 917 123 4567");
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Me", "Sign out"]);
    expect(document.activeElement).toBe(items[0]);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(items[1]);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(items[0]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("Me goes to the profile; a click outside closes the menu", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    await user.click(await screen.findByRole("button", { name: /^Your account/ }));
    expect(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Me" }).getAttribute("href")).toBe("/rider/me");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("Sign out signs out and goes to the sign-in page", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AppShell role="rider">x</AppShell>);
    await user.click(await screen.findByRole("button", { name: /^Your account/ }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/sign-in"));
    expect(loggedOut).toBe(1);
  });
});

describe("UI87-7: the selfie is the rider's picture", () => {
  it("shows the selfie when there is one, initials when there is none or it fails to load", () => {
    const { rerender, container } = renderWithQuery(<RiderAvatar name="Juan Cruz" hasSelfie className="size-10" />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("/api/rider/photos/selfie");
    expect(img.getAttribute("alt")).toBe("");
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("JC");

    rerender(<RiderAvatar name="Ana" hasSelfie={false} className="size-10" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("A");
  });
});

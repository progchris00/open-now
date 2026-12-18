import { act, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { backgroundHeader, IdleWatch, markActive } from "@/admin/shell/IdleWatch";
import { API, server } from "@/test/msw";

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/orders",
  useRouter: () => ({ push: vi.fn(), replace }),
  useSearchParams: () => search,
}));

let pinged = 0;
let loggedOut = 0;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  replace.mockClear();
  pinged = 0;
  loggedOut = 0;
  localStorage.clear();
  document.cookie = "csrftoken=test";
  server.use(
    http.get(`${API}/api/auth/me`, () => {
      pinged += 1;
      return HttpResponse.json({});
    }),
    http.post(`${API}/api/auth/logout`, () => {
      loggedOut += 1;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  markActive();
});

afterEach(() => vi.useRealTimers());

const minutes = (n: number) => act(() => vi.advanceTimersByTime(n * 60_000));

describe("sign out when idle (UI36-2)", () => {
  it("warns a minute before, and Stay signed in keeps the session", async () => {
    render(<IdleWatch minutes={30} />);
    await minutes(28.9);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await minutes(0.2);
    const warning = screen.getByRole("alertdialog", { name: "Still there?" });
    expect(warning.textContent).toMatch(/signed out in [1-6]?\d seconds/);
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    await vi.waitFor(() => expect(pinged).toBe(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await minutes(5);
    expect(replace).not.toHaveBeenCalled();
  });

  it("signs out and goes to sign-in with the page to come back to", async () => {
    render(<IdleWatch minutes={30} />);
    await minutes(30.1);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/login?next=%2Fadmin%2Forders&why=idle"));
    expect(loggedOut).toBe(1);
  });

  it("typing or clicking counts as activity", async () => {
    render(<IdleWatch minutes={30} />);
    await minutes(20);
    fireEvent.keyDown(document, { key: "a" });
    await minutes(20);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("another tab's activity counts too", async () => {
    render(<IdleWatch minutes={30} />);
    await minutes(25);
    act(() => {
      localStorage.setItem("openow-admin-active", String(Date.now()));
      window.dispatchEvent(new StorageEvent("storage", { key: "openow-admin-active" }));
    });
    await minutes(10);
    expect(replace).not.toHaveBeenCalled();
  });

  it("requests are marked background when nobody touched the page for a minute", async () => {
    markActive();
    expect(backgroundHeader()).toBe(false);
    await minutes(2);
    expect(backgroundHeader()).toBe(true);
  });
});

describe("sign-in after an idle sign-out", () => {
  it("says why", async () => {
    vi.useRealTimers();
    search = new URLSearchParams("why=idle&next=/admin/orders");
    const { AdminSignIn } = await import("@/admin/sign-in/AdminSignIn");
    const { renderWithQuery } = await import("@/test/render");
    renderWithQuery(<AdminSignIn />);
    expect(screen.getByRole("status").textContent).toBe("You were signed out after 30 minutes without activity.");
    search = new URLSearchParams();
  });
});

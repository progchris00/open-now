import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AccountScreen } from "../AccountScreen";
import { homeFor, safeNext } from "../routes";
import { SignInScreen } from "../SignInScreen";


const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/account",
}));

const ME = { role: "customer", mobile: "+639171234567", name: "", status: "active" };

beforeEach(() => replace.mockReset());

describe("routes", () => {
  it("sends each role home and keeps only same-site next paths", () => {
    expect(homeFor("rider")).toBe("/rider");
    expect(safeNext("/cart")).toBe("/cart");
    expect(safeNext("//evil.example")).toBeNull();
    expect(safeNext("https://evil.example")).toBeNull();
    expect(safeNext(undefined)).toBeNull();
  });
});

describe("SignInScreen", () => {
  it("goes to the next page after signing in", async () => {
    server.use(
      http.post(`${API}/api/auth/code`, () =>
        HttpResponse.json({ expires_in_seconds: 300, resend_in_seconds: 60 }, { status: 202 }),
      ),
      http.post(`${API}/api/auth/verify`, () => HttpResponse.json(ME)),
    );
    const user = userEvent.setup();
    renderWithQuery(<SignInScreen next="/checkout" />);

    await user.type(screen.getByLabelText("Mobile number"), "09171234567");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    await user.type(await screen.findByLabelText("6-digit code"), "123456");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/checkout"));
  });
});

describe("AccountScreen", () => {
  it("shows the number and signs out", async () => {
    let signedOut = false;
    server.use(
      http.get(`${API}/api/auth/me`, () =>
        signedOut ? HttpResponse.json({}, { status: 403 }) : HttpResponse.json(ME),
      ),
      http.post(`${API}/api/auth/logout`, () => {
        signedOut = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<AccountScreen />);

    expect(await screen.findByText("+639171234567")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("link", { name: "Sign in" })).toBeTruthy();
  });

  it("shows an error with retry", async () => {
    server.use(http.get(`${API}/api/auth/me`, () => HttpResponse.json({}, { status: 500 })));
    renderWithQuery(<AccountScreen />);

    expect(await screen.findByText("Your account could not be loaded.")).toBeTruthy();
  });
});

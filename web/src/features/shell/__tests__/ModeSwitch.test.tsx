import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ModeSwitch } from "../ModeSwitch";


function signedInAs(role: string | null) {
  server.use(
    http.get(`${API}/api/auth/me`, () =>
      role
        ? HttpResponse.json({ role, mobile: "+639171234567", name: "", status: "active", mfa_verified: false })
        : new HttpResponse(null, { status: 403 }),
    ),
  );
}

describe("ModeSwitch (X1)", () => {
  it("a rider ordering food can go back to rider mode", async () => {
    signedInAs("rider");
    renderWithQuery(<ModeSwitch area="customer" />);

    const link = await screen.findByRole("link", { name: "Back to rider mode" });
    expect(link.getAttribute("href")).toBe("/rider");
  });

  it("a merchant ordering food can go back to the shop", async () => {
    signedInAs("merchant");
    renderWithQuery(<ModeSwitch area="customer" />);

    expect((await screen.findByRole("link", { name: "Back to my shop" })).getAttribute("href")).toBe(
      "/merchant",
    );
  });

  it("riders and merchants can switch to ordering food", async () => {
    signedInAs("rider");
    renderWithQuery(<ModeSwitch area="rider" />);

    expect((await screen.findByRole("link", { name: "Order food" })).getAttribute("href")).toBe("/");
  });

  it("customers, admins and guests see no switch", async () => {
    for (const role of ["customer", "admin", null]) {
      signedInAs(role);
      const { container, unmount } = renderWithQuery(<ModeSwitch area="customer" />);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(container.querySelector("a")).toBeNull();
      unmount();
    }
  });
});

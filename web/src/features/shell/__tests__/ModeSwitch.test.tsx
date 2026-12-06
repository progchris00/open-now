import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CustomerModeSwitch } from "../CustomerModeSwitch";
import { ModeSwitch } from "../ModeSwitch";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: push }),
  usePathname: () => "/",
}));

function signedInAs(role: string | null) {
  server.use(
    http.get(`${API}/api/auth/me`, () =>
      role
        ? HttpResponse.json({
            role,
            mobile: "+639171234567",
            name: "",
            status: "active",
            mfa_verified: false,
            shop_role: role === "merchant" ? "owner" : null,
          })
        : new HttpResponse(null, { status: 403 }),
    ),
    http.get(`${API}/api/merchant/orders`, () => HttpResponse.json([])),
  );
}

beforeEach(() => {
  push.mockReset();
  window.localStorage.clear();
});

describe("Customer mode (M8)", () => {
  it("the switch turns customer mode on and opens the customer home", async () => {
    const user = userEvent.setup();
    signedInAs("merchant");
    renderWithQuery(<CustomerModeSwitch />);

    const toggle = await screen.findByRole("switch", { name: "Customer mode" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(window.localStorage.getItem("openow-customer-mode")).toBe("on");
    expect(push).toHaveBeenCalledWith("/");
  });

  it("the bar on customer pages goes back to the shop and turns it off", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("openow-customer-mode", "on");
    signedInAs("merchant");
    renderWithQuery(<ModeSwitch area="customer" />);

    expect(await screen.findByText("Customer mode")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back to my shop" }));
    expect(window.localStorage.getItem("openow-customer-mode")).toBe("off");
    expect(push).toHaveBeenCalledWith("/merchant");
  });

  it("a rider gets back to rider mode", async () => {
    signedInAs("rider");
    renderWithQuery(<ModeSwitch area="customer" />);
    expect(await screen.findByRole("button", { name: "Back to rider mode" })).toBeTruthy();
  });

  it("no Order food button on the merchant and rider pages", async () => {
    signedInAs("rider");
    const { container } = renderWithQuery(<ModeSwitch area="rider" />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container.textContent).not.toContain("Order food");
  });

  it("a new order shows a banner on customer pages", async () => {
    signedInAs("merchant");
    server.use(
      http.get(`${API}/api/merchant/orders`, () =>
        HttpResponse.json([{ id: 41, status: "new" }]),
      ),
    );
    renderWithQuery(<ModeSwitch area="customer" />);

    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("New order at your shop");
  });

  it("customers, admins and guests see nothing", async () => {
    for (const role of ["customer", "admin", null]) {
      signedInAs(role);
      const { container, unmount } = renderWithQuery(<ModeSwitch area="customer" />);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(container.querySelector("button")).toBeNull();
      unmount();
    }
  });
});

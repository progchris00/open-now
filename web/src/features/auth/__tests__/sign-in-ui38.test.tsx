import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CodeForm } from "../CodeForm";
import { SignInScreen } from "../SignInScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/sign-in", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

let sent: string[];
let verified: string[];

beforeEach(() => {
  sent = [];
  verified = [];
  server.use(
    http.post(`${API}/api/auth/code`, async ({ request }) => {
      sent.push(((await request.json()) as { mobile: string }).mobile);
      return HttpResponse.json({ expires_in_seconds: 300, resend_in_seconds: 60 }, { status: 202 });
    }),
    http.post(`${API}/api/auth/verify`, async ({ request }) => {
      verified.push(((await request.json()) as { code: string }).code);
      return HttpResponse.json({ role: "customer", mobile: "+639171234567", name: "", status: "active" });
    }),
  );
});

describe("sign-in (UI38-2)", () => {
  it("has the logo, the rider look and no app navigation", () => {
    // UI87-1: the page draws the entry frame itself.
    const { container } = renderWithQuery(<SignInScreen />);
    expect(container.querySelector('[data-app="rider"]')).toBeTruthy();
    expect(screen.getByRole("img", { name: "Openow" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: /main/i })).toBeNull();
  });

  it("shows +63 and takes the number with or without the 0", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);
    expect(screen.getByText("+63")).toBeTruthy();
    await user.type(screen.getByLabelText("Mobile number"), "917 123 4567");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("group", { name: "6-digit code" });
    expect(sent).toEqual(["09171234567"]);
  });

  it("signs in on the sixth digit, without pressing a button", async () => {
    const signedIn = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={signedIn} />);
    await user.type(screen.getByLabelText("Mobile number"), "09171234567");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    const group = await screen.findByRole("group", { name: "6-digit code" });
    await user.click(within(group).getByLabelText("Digit 1 of 6"));
    await user.keyboard("123456");
    await vi.waitFor(() => expect(signedIn).toHaveBeenCalled());
    expect(verified).toEqual(["123456"]);
  });
});

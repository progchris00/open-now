import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CodeForm } from "../CodeForm";

afterEach(() => vi.useRealTimers());

describe("UI72 a code sent moments ago: go to the code, with a live countdown", () => {
  it("turns resend_too_soon into the code step counting down each second", async () => {
    server.use(
      http.post(`${API}/api/auth/code`, () =>
        HttpResponse.json({ code: "resend_too_soon", detail: "Wait 42 seconds before asking again.", retry_in_seconds: 42 }, { status: 429 }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={() => {}} />);
    await user.type(screen.getByLabelText("Mobile number"), "9171234567");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("button", { name: /Resend code in 4[12]s/ })).toBeTruthy();
    expect(screen.queryByText(/Wait 42 seconds/)).toBeNull();
    await act(() => new Promise((r) => setTimeout(r, 2100)));
    expect(screen.getByRole("button", { name: /Resend code in (39|40)s/ })).toBeTruthy();
  });
});

import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { CodeForm } from "../CodeForm";


const ACCOUNT = { role: "customer", mobile: "+639171234567", name: "", status: "active" };

let codeRequests = 0;

beforeEach(() => {
  codeRequests = 0;
  server.use(
    http.post(`${API}/api/auth/code`, () => {
      codeRequests += 1;
      return HttpResponse.json(
        { expires_in_seconds: 300, resend_in_seconds: 60 },
        { status: 202 },
      );
    }),
    http.post(`${API}/api/auth/verify`, async ({ request }) => {
      const body = (await request.json()) as { code: string };
      return body.code === "123456"
        ? HttpResponse.json(ACCOUNT)
        : HttpResponse.json(
            { code: "invalid_code", detail: "That code is wrong or has expired." },
            { status: 400 },
          );
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

async function requestCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Mobile number"), "0917 123 4567");
  await user.click(screen.getByRole("button", { name: "Send code" }));
  // UI38-2: six boxes in one group.
  const group = await screen.findByRole("group", { name: "6-digit code" });
  return group.querySelector("input") as HTMLInputElement;
}

describe("CodeForm (C3b)", () => {
  it("sends_code: asks for the number, then the code", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);

    await requestCode(user);

    expect(codeRequests).toBe(1);
    expect(screen.getByText(/We texted a code to/).textContent).toMatch(/We texted a code to 0917 123 4567/);
  });

  it("checks the number before sending", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);

    await user.type(screen.getByLabelText("Mobile number"), "12345");
    await user.click(screen.getByRole("button", { name: "Send code" }));

    expect(await screen.findByText(/Enter a Philippine mobile number/)).toBeTruthy();
    expect(codeRequests).toBe(0);
  });

  it("signs in with the right code", async () => {
    const onSignedIn = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={onSignedIn} />);

    await user.type(await requestCode(user), "123456");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(ACCOUNT));
  });

  it("shows_error_for_wrong_code", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);

    await user.type(await requestCode(user), "000000");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("That code is wrong or has expired.")).toBeTruthy();
  });

  it("shows when the number is blocked after too many tries", async () => {
    server.use(
      http.post(`${API}/api/auth/code`, () =>
        HttpResponse.json(
          { code: "too_many_attempts", detail: "Too many wrong codes. Try again later." },
          { status: 429 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);

    await user.type(screen.getByLabelText("Mobile number"), "09171234567");
    await user.click(screen.getByRole("button", { name: "Send code" }));

    expect(await screen.findByText("Too many wrong codes. Try again later.")).toBeTruthy();
  });

  it("resend_after_timer: resend unlocks when the timer runs out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);

    await requestCode(user);
    const resend = screen.getByRole("button", { name: /Resend code/ });
    expect(resend.hasAttribute("disabled")).toBe(true);
    expect(resend.textContent).toContain("60");

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(resend.hasAttribute("disabled")).toBe(false);
    await user.click(resend);
    expect(codeRequests).toBe(2);
  });

  it("lets the customer change the number", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CodeForm onSignedIn={vi.fn()} />);

    await requestCode(user);
    await user.click(screen.getByRole("button", { name: "Change number" }));

    expect(screen.getByLabelText("Mobile number")).toBeTruthy();
  });
});

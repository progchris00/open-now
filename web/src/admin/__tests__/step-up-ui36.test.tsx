import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, unwrap } from "@/api/client";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

let stepped = false;
let calls: string[] = [];

beforeEach(() => {
  document.cookie = "csrftoken=test";
  stepped = false;
  calls = [];
  server.use(
    http.patch(`${API}/api/admin/settings/:key`, async ({ request }) => {
      calls.push(`patch ${JSON.stringify(await request.json())}`);
      if (!stepped) return HttpResponse.json({ code: "step_up_required", detail: "Enter your code." }, { status: 403 });
      return HttpResponse.json({ key: "delivery_fee", value: 50 });
    }),
    http.post(`${API}/api/admin/step-up`, async ({ request }) => {
      const body = (await request.json()) as { code: string };
      calls.push(`step-up ${body.code}`);
      if (body.code === "000000") return HttpResponse.json({ code: "bad_code", detail: "That code is not right." }, { status: 400 });
      stepped = true;
      return HttpResponse.json({ ok: true });
    }),
  );
});

function Probe() {
  const [result, setResult] = useState("");
  return (
    <>
      <button
        onClick={() =>
          void unwrap(api.PATCH("/api/admin/settings/{key}", { params: { path: { key: "delivery_fee" } }, body: { value: 50 } as never }))
            .then(() => setResult("saved"))
            .catch(() => setResult("refused"))
        }
      >
        Save fee
      </button>
      <p>{result}</p>
    </>
  );
}

describe("step-up for risky actions (UI36-1)", () => {
  it("asks for the code, then sends the same request again", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><Probe /></AdminRoot>);
    await user.click(screen.getByRole("button", { name: "Save fee" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
    await user.type(within(within(dialog).getByRole("group", { name: "Authenticator code" })).getByLabelText("Digit 1 of 6"), "123456");
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("saved")).toBeTruthy();
    expect(calls).toEqual(['patch {"value":50}', "step-up 123456", 'patch {"value":50}']);
    expect(screen.queryByRole("dialog", { name: "Confirm it's you" })).toBeNull();
  });

  it("a wrong code says so and stays open", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><Probe /></AdminRoot>);
    await user.click(screen.getByRole("button", { name: "Save fee" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
    await user.type(within(within(dialog).getByRole("group", { name: "Authenticator code" })).getByLabelText("Digit 1 of 6"), "000000");
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(await within(dialog).findByText("That code didn't work. Codes change every 30 seconds.")).toBeTruthy();
  });

  it("a recovery code can be used instead", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><Probe /></AdminRoot>);
    await user.click(screen.getByRole("button", { name: "Save fee" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
    await user.click(within(dialog).getByRole("button", { name: "Use a recovery code" }));
    await user.type(within(dialog).getByLabelText("Recovery code"), "abcd-0001");
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("saved")).toBeTruthy();
    expect(calls[1]).toBe("step-up abcd-0001");
  });

  it("cancel leaves it unsaved", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><Probe /></AdminRoot>);
    await user.click(screen.getByRole("button", { name: "Save fee" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("refused")).toBeTruthy();
    expect(calls).toEqual(['patch {"value":50}']);
  });
});

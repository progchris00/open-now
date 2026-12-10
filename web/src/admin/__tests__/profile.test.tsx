import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ProfileDesk } from "../profile/ProfileDesk";

let me = { role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active" };
let calls: { url: string; body: unknown }[] = [];

beforeEach(() => {
  me = { role: "admin", mobile: "+639171234567", name: "Ana Reyes", status: "active" };
  calls = [];
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json(me)),
    http.patch(`${API}/api/auth/me`, async ({ request }) => {
      const body = (await request.json()) as { name: string };
      calls.push({ url: "name", body });
      me = { ...me, name: body.name };
      return HttpResponse.json(me);
    }),
    http.post(`${API}/api/me/mobile/code`, async ({ request }) => {
      const body = (await request.json()) as { authenticator_code?: string };
      calls.push({ url: "code", body });
      if (body.authenticator_code !== "123456") {
        return HttpResponse.json({ code: "authenticator_wrong", detail: "That authenticator code is not right." }, { status: 403 });
      }
      return HttpResponse.json({ sent: true });
    }),
    http.post(`${API}/api/me/mobile`, async ({ request }) => {
      const body = (await request.json()) as { code: string; mobile: string };
      calls.push({ url: "change", body });
      if (body.code !== "654321") return HttpResponse.json({ code: "wrong_code", detail: "That code is not right." }, { status: 400 });
      me = { ...me, mobile: "+639181112222" };
      return HttpResponse.json({ mobile: me.mobile });
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><ProfileDesk /></AdminRoot>);

describe("profile page (UI8-2)", () => {
  it("shows name, mobile and role", async () => {
    render();
    expect(screen.getByRole("heading", { level: 1, name: "Profile" })).toBeTruthy();
    expect(await screen.findByText("Ana Reyes")).toBeTruthy();
    expect(screen.getByText("+63 917 123 4567")).toBeTruthy();
    expect(screen.getByText("Admin")).toBeTruthy();
  });

  it("edit the name: checks length, confirms before → after, Cancel keeps it", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Edit name" }));
    const box = screen.getByLabelText("Your name");
    await user.clear(box);
    await user.type(box, "A");
    await user.click(screen.getByRole("button", { name: "Save name" }));
    expect(screen.getByText("Use 2 to 80 characters.")).toBeTruthy();
    await user.clear(box);
    await user.type(box, "Ana R. Cruz");
    await user.click(screen.getByRole("button", { name: "Save name" }));
    let dialog = screen.getByRole("alertdialog", { name: "Change your name?" });
    expect(within(dialog).getByText("Ana Reyes")).toBeTruthy();
    expect(within(dialog).getByText("Ana R. Cruz")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(calls).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Save name" }));
    dialog = screen.getByRole("alertdialog", { name: "Change your name?" });
    await user.click(within(dialog).getByRole("button", { name: "Change name" }));
    expect(await screen.findByText("Ana R. Cruz")).toBeTruthy();
    expect(calls).toEqual([{ url: "name", body: { name: "Ana R. Cruz" } }]);
  });

  it("change number: authenticator, new number, texted code, then done", async () => {
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Change number" }));
    const drawer = screen.getByRole("dialog", { name: "Change your number" });
    await user.type(within(drawer).getByLabelText("New mobile number"), "0918 111 2222");
    await user.type(within(drawer).getByLabelText(/Authenticator code/), "000000");
    await user.click(within(drawer).getByRole("button", { name: "Send code" }));
    expect(await within(drawer).findByText("That authenticator code is not right.")).toBeTruthy();
    await user.clear(within(drawer).getByLabelText(/Authenticator code/));
    await user.type(within(drawer).getByLabelText(/Authenticator code/), "123456");
    await user.click(within(drawer).getByRole("button", { name: "Send code" }));
    expect(await within(drawer).findByText(/We texted a code to 0918 111 2222/)).toBeTruthy();
    expect(within(drawer).getByRole("button", { name: /Resend in/ }).hasAttribute("disabled")).toBe(true);
    const code = within(drawer).getByRole("group", { name: "Code from the text" });
    await user.click(within(code).getAllByRole("textbox")[0]);
    await user.paste("111111");
    await user.click(within(drawer).getByRole("button", { name: "Change number" }));
    expect(await within(drawer).findByText("That code is not right.")).toBeTruthy();
    await user.click(within(code).getAllByRole("textbox")[0]);
    await user.keyboard("{Control>}a{/Control}");
    await user.paste("654321");
    await user.click(within(drawer).getByRole("button", { name: "Change number" }));
    expect(await screen.findByText("+63 918 111 2222")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Change your number" })).toBeNull();
  });
});

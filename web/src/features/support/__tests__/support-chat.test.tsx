import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SupportChat } from "../SupportChat";

let posted: unknown[] = [];
let readOnly = false;
beforeEach(() => {
  posted = [];
  readOnly = false;
  server.use(
    http.get(`${API}/api/support-chat`, () =>
      HttpResponse.json({
        id: 1,
        read_only: readOnly,
        messages: [{ id: 1, side: "admin", author: "Ana, Openow", body: "Hello from Openow", created_at: "2026-12-11T08:00:00+08:00" }],
      }),
    ),
    http.post(`${API}/api/support-chat`, async ({ request }) => {
      posted.push(await request.json());
      return HttpResponse.json({ id: 2, side: "party", author: "You", body: "Hi", created_at: new Date().toISOString() }, { status: 201 });
    }),
  );
});

describe("Openow support in the merchant and rider apps (UI16-5)", () => {
  it("shows Openow's messages and sends a reply", async () => {
    const user = userEvent.setup();
    renderWithQuery(<SupportChat />);
    expect(await screen.findByText("Hello from Openow")).toBeTruthy();
    expect(screen.getByText(/Ana, Openow/)).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "Message Openow" }), "Hi");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await vi.waitFor(() => expect(posted).toEqual([{ body: "Hi" }]));
  });

  it("read-only when the shop or rider is disabled", async () => {
    readOnly = true;
    renderWithQuery(<SupportChat />);
    expect(await screen.findByText(/can't reply/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

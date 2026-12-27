import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { SupportChat } from "../SupportChat";

let posted: unknown[];
let fail: boolean;

beforeEach(() => {
  posted = [];
  fail = false;
  server.use(
    http.get(`${API}/api/support-chat`, () =>
      HttpResponse.json({
        id: 1,
        read_only: false,
        admin_read_at: null,
        last_read_at: "2026-12-11T08:30:00+08:00",
        messages: [
          { id: 1, side: "admin", author: "Ana, Openow", body: "Old one", created_at: "2026-12-11T08:00:00+08:00" },
          { id: 2, side: "admin", author: "Ana, Openow", body: "New one", created_at: "2026-12-11T09:00:00+08:00" },
        ],
      }),
    ),
    http.post(`${API}/api/support-chat`, async ({ request }) => {
      posted.push(await request.json());
      if (fail) return HttpResponse.json({ detail: "Server down" }, { status: 503 });
      return HttpResponse.json({ id: 3, side: "party", author: "You", body: "x", created_at: new Date().toISOString() }, { status: 201 });
    }),
  );
});

describe("messenger-style support for riders (UI39-3)", () => {
  it("UI44-1 quick replies wrap on small screens instead of scrolling sideways", async () => {
    renderWithQuery(<SupportChat variant="messenger" />);
    const quick = await screen.findByRole("group", { name: "Quick replies" });
    expect(quick.className).toContain("flex-wrap");
    expect(quick.className).not.toContain("overflow-x-auto");
  });

  it("has a chat header and a New messages line at the first unread", async () => {
    renderWithQuery(<SupportChat variant="messenger" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Customer service" })).toBeTruthy();
    expect(screen.getByText("Usually replies within minutes")).toBeTruthy();
    const log = screen.getByRole("log", { name: "Messages with Openow" });
    const line = within(log).getByText("New messages");
    // The line sits after "Old one" and before "New one".
    const text = log.textContent ?? "";
    expect(text.indexOf("Old one")).toBeLessThan(text.indexOf("New messages"));
    expect(text.indexOf("New messages")).toBeLessThan(text.indexOf("New one"));
    expect(line).toBeTruthy();
  });

  it("a quick reply fills the box and is not sent by itself", async () => {
    const user = userEvent.setup();
    renderWithQuery(<SupportChat variant="messenger" />);
    await user.click(await screen.findByRole("button", { name: "I'm on my way" }));
    expect((screen.getByRole("textbox", { name: "Message Openow" }) as HTMLTextAreaElement).value).toBe("I'm on my way");
    expect(posted).toEqual([]);
  });

  it("a failed send keeps the text and offers a retry", async () => {
    fail = true;
    const user = userEvent.setup();
    renderWithQuery(<SupportChat variant="messenger" />);
    await user.type(await screen.findByRole("textbox", { name: "Message Openow" }), "Help");
    await user.click(screen.getByRole("button", { name: "Send" }));
    const retry = await screen.findByRole("button", { name: /Not sent. Tap to retry/ });
    expect((screen.getByRole("textbox", { name: "Message Openow" }) as HTMLTextAreaElement).value).toBe("Help");
    fail = false;
    await user.click(retry);
    await screen.findByRole("textbox", { name: "Message Openow" });
    expect(posted).toHaveLength(2);
  });

  it("shops keep the plain chat (no quick replies)", async () => {
    renderWithQuery(<SupportChat />);
    await screen.findByText("Old one");
    expect(screen.queryByRole("button", { name: "I'm on my way" })).toBeNull();
  });
});

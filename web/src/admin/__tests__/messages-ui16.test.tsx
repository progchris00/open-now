import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { MessageButton } from "../messages/MessageButton";
import { MessagesDesk } from "../messages/MessagesDesk";
import { PAGES } from "../shell/routes";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/messages",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const THREADS = [
  { id: 1, party_kind: "shop", party_id: 5, party_name: "Kape Kalibo", last_message: "Uploaded!", last_at: "2026-12-11T09:00:00+08:00", unread: 1, read_only: false },
  { id: 2, party_kind: "rider", party_id: 9, party_name: "Juan", last_message: "OK po", last_at: "2026-12-10T09:00:00+08:00", unread: 0, read_only: false },
];
let messages = [
  { id: 10, side: "admin", author: "Ana, Openow", body: "Please upload your permit.", created_at: "2026-12-11T08:00:00+08:00" },
  { id: 11, side: "party", author: "Kape Kalibo", body: "Uploaded!", created_at: "2026-12-11T09:00:00+08:00" },
];
let posted: unknown[] = [];

beforeEach(() => {
  nav.search = "";
  posted = [];
  server.use(
    http.get(`${API}/api/admin/inbox/threads`, () => HttpResponse.json(THREADS)),
    http.get(`${API}/api/admin/inbox/threads/for`, () => HttpResponse.json(THREADS[0])),
    http.get(`${API}/api/admin/inbox/threads/1/messages`, () => HttpResponse.json(messages)),
    http.post(`${API}/api/admin/inbox/threads/1/messages`, async ({ request }) => {
      const body = await request.json();
      posted.push(body);
      const made = { id: 12, side: "admin", author: "You, Openow", body: (body as { body: string }).body, created_at: new Date().toISOString() };
      messages = [...messages, made];
      return HttpResponse.json(made, { status: 201 });
    }),
  );
});

describe("Messages (UI16-5)", () => {
  it("is in the admin nav", () => {
    expect(PAGES.some((p) => p.href === "/admin/messages")).toBe(true); // UI17: reached from the top bar
  });

  it("threads on the left with unread; the conversation on the right; Enter sends", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><MessagesDesk /></AdminRoot>);
    const list = await screen.findByRole("list", { name: "Conversations" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByRole("button", { name: /Kape Kalibo.*1\s*unread/ })).toBeTruthy();
    await user.click(within(list).getByRole("button", { name: /Kape Kalibo/ }));
    const log = await screen.findByRole("log", { name: "Messages with Kape Kalibo" });
    expect(within(log).getByText("Please upload your permit.")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "Message Kape Kalibo" }), "Thank you!{Enter}");
    await vi.waitFor(() => expect(posted).toEqual([{ body: "Thank you!" }]));
  });

  it("a Message button opens the same thread in a side drawer", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><MessageButton party={{ shop: 5 }} name="Kape Kalibo" /></AdminRoot>);
    await user.click(screen.getByRole("button", { name: "Message" }));
    const drawer = await screen.findByRole("dialog", { name: "Messages with Kape Kalibo" });
    expect(await within(drawer).findByText("Uploaded!")).toBeTruthy();
  });
});

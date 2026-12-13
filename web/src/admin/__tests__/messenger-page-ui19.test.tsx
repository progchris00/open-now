import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { MessagesDesk } from "../messages/MessagesDesk";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/messages",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const THREADS = [
  { id: 1, party_kind: "shop", party_id: 5, party_name: "Kape Kalibo", last_message: "Thanks", last_side: "admin", last_at: "2026-12-11T09:20:00+08:00", unread: 0, read_only: false, party_read_at: "2026-12-11T09:30:00+08:00", photo: "/media/kape.jpg" },
  { id: 2, party_kind: "rider", party_id: 9, party_name: "Juan", last_message: "OK po", last_side: "party", last_at: "2026-12-10T09:00:00+08:00", unread: 2, read_only: false, party_read_at: null, photo: null },
];
const MESSAGES = [
  { id: 1, side: "party", author: "Kape Kalibo", body: "Hello", created_at: "2026-12-11T08:00:00+08:00" },
  { id: 2, side: "party", author: "Kape Kalibo", body: "Are you there?", created_at: "2026-12-11T08:01:00+08:00" },
  { id: 3, side: "admin", author: "Ana, Openow", body: "Thanks", created_at: "2026-12-11T09:20:00+08:00" },
];

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/inbox/threads`, () => HttpResponse.json(THREADS)),
    http.get(`${API}/api/admin/inbox/threads/1/messages`, () => HttpResponse.json(MESSAGES)),
  );
});

describe("Messages page, Messenger style (UI19-1)", () => {
  it("chat list: avatars, You: prefix, unread, filters", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><MessagesDesk /></AdminRoot>);
    const list = await screen.findByRole("list", { name: "Chats" });
    expect(within(list).getByText("You: Thanks")).toBeTruthy();
    expect(within(list).getByRole("button", { name: /Juan.*unread/ })).toBeTruthy();
    expect(list.querySelector("img")?.getAttribute("src")).toBe("/media/kape.jpg");
    await user.click(screen.getByRole("radio", { name: "Unread" }));
    expect(within(list).queryByText("Kape Kalibo")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "All" }));
    await user.type(screen.getByRole("searchbox", { name: "Search chats" }), "kape");
    expect(within(list).queryByText("Juan")).toBeNull();
  });

  it("chat: grouped bubbles, a time divider, Seen, and the details panel", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><MessagesDesk /></AdminRoot>);
    await user.click(await screen.findByRole("button", { name: /Kape Kalibo/ }));
    const log = await screen.findByRole("log", { name: "Messages with Kape Kalibo" });
    expect(await within(log).findByText("Are you there?")).toBeTruthy();
    expect(log.querySelectorAll("[data-divider]").length).toBe(2);
    expect(log.querySelectorAll("[data-group]").length).toBe(2);
    expect(within(log).getByText(/Seen/)).toBeTruthy(); // UI20-4: "Seen ✓✓"
    const details = screen.getByRole("complementary", { name: "Details" });
    expect(within(details).getByRole("link", { name: "Open shop page" }).getAttribute("href")).toBe("/admin/shops/5");
  });
});

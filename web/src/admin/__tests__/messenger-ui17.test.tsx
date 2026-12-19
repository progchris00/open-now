import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { MessengerMenu } from "../messages/MessengerMenu";
import { PAGES } from "../shell/routes";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const thread = (id: number, kind: string, name: string, unread: number) => ({
  id, party_kind: kind, party_id: id, party_name: name, last_message: `Hi from ${name}`, last_at: "2026-12-11T09:00:00+08:00", unread, read_only: false,
});
let threads = [thread(1, "shop", "Kape Kalibo", 2), thread(2, "rider", "Juan", 0), thread(3, "shop", "Bakery", 1)];

beforeEach(() => {
  threads = [thread(1, "shop", "Kape Kalibo", 2), thread(2, "rider", "Juan", 0), thread(3, "shop", "Bakery", 1)];
  server.use(
    http.get(`${API}/api/admin/inbox/threads`, () => HttpResponse.json(threads)),
    http.get(`${API}/api/admin/inbox/threads/:id/messages`, () => HttpResponse.json([])),
  );
});

const show = () => renderWithQuery(<AdminRoot><MessengerMenu /></AdminRoot>);

describe("Messages in the top bar (UI17)", () => {
  it("is no longer in the sidebar, but the page stays", () => {
    const page = PAGES.find((p) => p.href === "/admin/messages");
    expect(page?.rail).toBe(false);
  });

  it("badge counts conversations with unread messages", async () => {
    show();
    expect(await screen.findByRole("button", { name: "Messages, 2 unread" })).toBeTruthy();
  });

  it("shows 9+ and hides at zero", async () => {
    threads = Array.from({ length: 12 }, (_, i) => thread(i + 1, "shop", `Shop ${i}`, 1));
    const { unmount } = show();
    expect(await screen.findByText("9+")).toBeTruthy();
    unmount();
    threads = [thread(1, "shop", "A", 0)];
    show();
    expect(await screen.findByRole("button", { name: "Messages" })).toBeTruthy();
    expect(screen.queryByText("9+")).toBeNull();
  });

  it("opens a panel with filters, search and See all; Esc closes and returns focus", async () => {
    const user = userEvent.setup();
    show();
    const button = await screen.findByRole("button", { name: /Messages/ });
    await user.click(button);
    const panel = screen.getByRole("dialog", { name: "Messages" });
    expect(await within(panel).findByText("Kape Kalibo")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "See all in Messages" }).getAttribute("href")).toBe("/admin/messages");
    await user.click(within(panel).getByRole("radio", { name: "Riders" }));
    expect(within(panel).queryByText("Kape Kalibo")).toBeNull();
    expect(within(panel).getByText("Juan")).toBeTruthy();
    await user.click(within(panel).getByRole("radio", { name: "Unread" }));
    expect(within(panel).getByText("Kape Kalibo")).toBeTruthy();
    expect(within(panel).queryByText("Juan")).toBeNull();
    await user.click(within(panel).getByRole("radio", { name: "All" }));
    await user.type(within(panel).getByRole("searchbox", { name: "Search shops or riders" }), "bak");
    expect(within(panel).getByText("Bakery")).toBeTruthy();
    expect(within(panel).queryByText("Juan")).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Messages" })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("empty and error states", async () => {
    threads = [];
    const user = userEvent.setup();
    const { unmount } = show();
    await user.click(await screen.findByRole("button", { name: "Messages" }));
    expect(await screen.findByText(/No messages yet/)).toBeTruthy();
    unmount();
    server.use(http.get(`${API}/api/admin/inbox/threads`, () => new HttpResponse(null, { status: 500 })));
    show();
    await user.click(await screen.findByRole("button", { name: "Messages" }));
    expect(await screen.findByText(/Couldn't load messages/)).toBeTruthy();
  });

  it("a conversation opens a docked chat window; max two; minimise and close", async () => {
    const user = userEvent.setup();
    show();
    const open = async (name: string) => {
      await user.click(await screen.findByRole("button", { name: /^Messages/ }));
      await user.click(within(screen.getByRole("dialog", { name: "Messages" })).getByRole("button", { name: new RegExp(name) }));
    };
    await open("Kape Kalibo");
    expect(await screen.findByRole("region", { name: "Chat with Kape Kalibo" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Messages" })).toBeNull();
    await open("Juan");
    await open("Bakery");
    expect(screen.getAllByRole("region", { name: /^Chat with/ })).toHaveLength(2);
    expect(screen.queryByRole("region", { name: "Chat with Kape Kalibo" })).toBeNull();
    const bakery = screen.getByRole("region", { name: "Chat with Bakery" });
    await user.click(within(bakery).getByRole("button", { name: "Minimise chat with Bakery" }));
    expect(screen.queryByRole("log")).toBeTruthy();
    expect(within(bakery).queryByRole("log")).toBeNull();
    await user.click(within(bakery).getByRole("button", { name: "Close chat with Bakery" }));
    expect(screen.queryByRole("region", { name: "Chat with Bakery" })).toBeNull();
  });
});

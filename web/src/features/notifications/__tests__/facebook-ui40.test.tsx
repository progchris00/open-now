import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { NotificationsScreen } from "../NotificationsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/rider/notifications", useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
let calls: string[];

beforeEach(() => {
  calls = [];
  server.use(
    http.get(`${API}/api/notifications`, () =>
      HttpResponse.json({
        results: [
          { id: 1, kind: "offer", group: "offers", title: "New offer", body: "₱60 to Mabini", link: "", created_at: hoursAgo(1), read_at: null },
          { id: 2, kind: "bill", group: "money", title: "Cash settled", body: "", link: "", created_at: hoursAgo(50), read_at: hoursAgo(49) },
        ],
        next_before: null,
      }),
    ),
    http.post(`${API}/api/notifications/:id/unread`, ({ params }) => (calls.push(`unread ${params.id}`), HttpResponse.json({ unread: 2 }))),
    http.post(`${API}/api/notifications/:id/read`, ({ params }) => (calls.push(`read ${params.id}`), HttpResponse.json({ unread: 0 }))),
    http.delete(`${API}/api/notifications/:id`, ({ params }) => (calls.push(`delete ${params.id}`), new HttpResponse(null, { status: 204 }))),
  );
});
afterEach(() => vi.useRealTimers());

describe("Facebook-style notifications (UI40-2)", () => {
  it("splits New (unread, last day) from Earlier", async () => {
    renderWithQuery(<NotificationsScreen />);
    const fresh = await screen.findByRole("region", { name: "New" });
    expect(within(fresh).getByText("New offer")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Earlier" })).getByText("Cash settled")).toBeTruthy();
  });

  it("the page menu marks all as read", async () => {
    const user = userEvent.setup();
    let all = false;
    server.use(http.post(`${API}/api/notifications/read-all`, () => ((all = true), HttpResponse.json({ unread: 0 }))));
    renderWithQuery(<NotificationsScreen />);
    await user.click(await screen.findByRole("button", { name: "Notification options" }));
    await user.click(screen.getByRole("menuitem", { name: "Mark all as read" }));
    await vi.waitFor(() => expect(all).toBe(true));
  });

  it("a row menu marks read and unread", async () => {
    const user = userEvent.setup();
    renderWithQuery(<NotificationsScreen />);
    await user.click(await screen.findByRole("button", { name: "Options for: Cash settled" }));
    await user.click(screen.getByRole("menuitem", { name: "Mark as unread" }));
    await user.click(screen.getByRole("button", { name: "Options for: New offer" }));
    await user.click(screen.getByRole("menuitem", { name: "Mark as read" }));
    await vi.waitFor(() => expect(calls).toEqual(["unread 2", "read 1"]));
  });

  it("remove hides the row at once, Undo brings it back and nothing is sent", async () => {
    const user = userEvent.setup();
    renderWithQuery(<NotificationsScreen />);
    await user.click(await screen.findByRole("button", { name: "Options for: New offer" }));
    await user.click(screen.getByRole("menuitem", { name: "Remove this notification" }));
    expect(screen.queryByText("New offer")).toBeNull();
    expect(screen.getByText("Notification removed")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("New offer")).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("remove is sent after 5 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithQuery(<NotificationsScreen />);
    await user.click(await screen.findByRole("button", { name: "Options for: Cash settled" }));
    await user.click(screen.getByRole("menuitem", { name: "Remove this notification" }));
    await act(async () => {
      vi.advanceTimersByTime(5_100);
    });
    await vi.waitFor(() => expect(calls).toEqual(["delete 2"]));
  });
});

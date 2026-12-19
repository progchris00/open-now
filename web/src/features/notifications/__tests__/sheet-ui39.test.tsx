import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { Bell } from "../Bell";
import { NotificationsScreen } from "../NotificationsScreen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/rider", useRouter: () => ({ push, replace: vi.fn() }) }));

const now = new Date().toISOString();
const row = (id: number, kind: string, group: string, read = false) => ({
  id, kind, group, title: `Title ${id}`, body: `Body ${id}`, link: id === 1 ? "/rider" : "", created_at: now, read_at: read ? now : null,
});
let queries: URLSearchParams[];
let reads: string[];

beforeEach(() => {
  queries = [];
  reads = [];
  push.mockReset();
  server.use(
    http.get(`${API}/api/auth/me`, () => HttpResponse.json({ role: "rider", mobile: "+639170000004", name: "", status: "active" })),
    http.get(`${API}/api/notifications/unread-count`, () => HttpResponse.json({ unread: 2 })),
    http.get(`${API}/api/notifications`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      queries.push(q);
      const all = [row(1, "offer", "offers"), row(2, "bill", "money"), row(3, "order", "orders", true)];
      const rows = all.filter((r) => (q.get("unread") ? !r.read_at : true)).filter((r) => (q.get("group") ? r.group === q.get("group") : true));
      return HttpResponse.json({ results: rows, next_before: null });
    }),
    http.post(`${API}/api/notifications/:id/read`, ({ params }) => {
      reads.push(String(params.id));
      return HttpResponse.json({ unread: 1 });
    }),
    http.post(`${API}/api/notifications/read-all`, () => {
      reads.push("all");
      return HttpResponse.json({ unread: 0 });
    }),
  );
});

describe("notifications sheet (UI39-2)", () => {
  it("the bell opens a modal with the latest, and a way to see all", async () => {
    const user = userEvent.setup();
    renderWithQuery(<Bell />);
    await user.click(await screen.findByRole("button", { name: "Notifications, 2 unread" }));
    const sheet = await screen.findByRole("dialog", { name: "Notifications" });
    expect(await within(sheet).findByText("Title 1")).toBeTruthy();
    expect(within(sheet).getByRole("link", { name: "See all notifications" }).getAttribute("href")).toBe("/rider/notifications");
  });

  it("Unread shows only unread; Mark all as read sends once", async () => {
    const user = userEvent.setup();
    renderWithQuery(<Bell />);
    await user.click(await screen.findByRole("button", { name: /Notifications/ }));
    const sheet = await screen.findByRole("dialog", { name: "Notifications" });
    await user.click(within(sheet).getByRole("tab", { name: "Unread" }));
    expect(await within(sheet).findByText("Title 2")).toBeTruthy();
    expect(within(sheet).queryByText("Title 3")).toBeNull();
    await user.click(within(sheet).getByRole("button", { name: "Mark all as read" }));
    await vi.waitFor(() => expect(reads).toEqual(["all"]));
  });

  it("tapping a row marks it read, closes the sheet and opens its link", async () => {
    const user = userEvent.setup();
    renderWithQuery(<Bell />);
    await user.click(await screen.findByRole("button", { name: /Notifications/ }));
    const sheet = await screen.findByRole("dialog", { name: "Notifications" });
    await user.click(await within(sheet).findByText("Title 1"));
    await vi.waitFor(() => expect(reads).toEqual(["1"]));
    expect(push).toHaveBeenCalledWith("/rider");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("notifications page (UI39-2)", () => {
  it("filters by type on the server", async () => {
    const user = userEvent.setup();
    renderWithQuery(<NotificationsScreen />);
    await screen.findByText("Title 1");
    await user.click(screen.getByRole("radio", { name: "Money" }));
    expect(await screen.findByText("Title 2")).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByText("Title 1")).toBeNull());
    expect(queries.some((q) => q.get("group") === "money")).toBe(true);
  });
});

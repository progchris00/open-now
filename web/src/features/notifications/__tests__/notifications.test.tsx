import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { SoundUnlock } from "@/features/merchant/SoundUnlock";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { Bell } from "../Bell";
import { NotificationsScreen } from "../NotificationsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));

const me = http.get(`${API}/api/auth/me`, () =>
  HttpResponse.json({ role: "merchant", mobile: "+639171234567", name: "", status: "active", mfa_verified: false, shop_role: "owner" }),
);

describe("Notifications (N1)", () => {
  it("the bell shows the unread count", async () => {
    server.use(me, http.get(`${API}/api/notifications/unread-count`, () => HttpResponse.json({ unread: 3 })));
    renderWithQuery(<Bell />);
    const bell = await screen.findByRole("button", { name: "Notifications, 3 unread" });
    expect(bell.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("lists notifications and marks one read", async () => {
    const read: number[] = [];
    server.use(
      http.get(`${API}/api/notifications`, () =>
        HttpResponse.json({
          results: [
            { id: 2, kind: "order_new", title: "Order update", body: "New order #12", link: "", created_at: "2026-12-06T10:00:00+08:00", read_at: null },
            { id: 1, kind: "x", title: "Old news", body: "", link: "", created_at: "2026-12-05T10:00:00+08:00", read_at: "2026-12-05T11:00:00+08:00" },
          ],
          next_before: null,
        }),
      ),
      http.post(`${API}/api/notifications/2/read`, () => {
        read.push(2);
        return HttpResponse.json({ unread: 0 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<NotificationsScreen />);

    const unread = await screen.findByRole("listitem", { name: "Unread: Order update" });
    expect(screen.getByRole("listitem", { name: "Old news" })).toBeTruthy();
    await user.click(unread.querySelector("button")!);
    await vi.waitFor(() => expect(read).toEqual([2]));
  });

  it("asks for a tap to turn on the order sound", () => {
    renderWithQuery(<SoundUnlock />);
    const ask = screen.getByRole("button", { name: "Tap to turn on order sound" });
    fireEvent.click(ask);
    expect(screen.queryByRole("button", { name: "Tap to turn on order sound" })).toBeNull();
  });
});

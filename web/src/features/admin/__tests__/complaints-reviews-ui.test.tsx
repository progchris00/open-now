import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ComplaintsScreen } from "@/features/support/ComplaintsScreen";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { ReviewsScreen } from "../ReviewsScreen";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/complaints" }));

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

beforeEach(() => {
  server.use(
    http.get(`${API}/api/admin/complaints`, () =>
      HttpResponse.json([
        { id: 5, order: 42, type: "not_my_order", details: "Not me", status: "open", resolution: "", created_at: hoursAgo(3) },
        { id: 6, order: 43, type: "late", details: "Two hours late", status: "resolved", resolution: "Refunded the fee", created_at: hoursAgo(30) },
      ]),
    ),
    http.get(`${API}/api/admin/blocks`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/reviews`, () =>
      HttpResponse.json({
        results: [
          {
            id: 5, order_id: 41, shop_name: "Lola's Kitchen", name: "Ana C.", shop_rating: 4, rider_rating: null,
            comment: "Masarap", shop_reply: "", hidden: false, hidden_reason: "", created_at: "2026-12-01T03:00:00Z",
          },
        ],
        next_page: null,
      }),
    ),
  );
});

describe("Complaints (UI3-8)", () => {
  it("filters by status with counts, open first", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ComplaintsScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Complaints" })).toBeTruthy();
    const status = screen.getByRole("group", { name: "Status" });
    const open = within(status).getByRole("button", { name: /Open/ });
    expect(open.getAttribute("aria-pressed")).toBe("true");
    expect(await within(open).findByText("1")).toBeTruthy();
    expect(await screen.findByText("Not me")).toBeTruthy();
    expect(screen.queryByText("Two hours late")).toBeNull();

    await user.click(within(status).getByRole("button", { name: /Resolved/ }));
    expect(screen.getByText("Two hours late")).toBeTruthy();
    expect(screen.getByText("Refunded the fee")).toBeTruthy();
    expect(screen.queryByText("Not me")).toBeNull();
  });

  it("a complaint reads in words, shows its age and links to the order", async () => {
    renderWithQuery(<ComplaintsScreen />);
    const card = (await screen.findByText("Not me")).closest("article")!;
    expect(within(card).getByText("Not my order")).toBeTruthy();
    expect(within(card).getByText("3 h ago")).toBeTruthy();
    expect(within(card).getByRole("link", { name: "Order #42" }).getAttribute("href")).toBe("/admin/orders?id=42");
  });
});

describe("Reviews (UI3-8)", () => {
  it("has a page header and keeps the spoken rating", async () => {
    renderWithQuery(<ReviewsScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Reviews" })).toBeTruthy();
    expect(screen.getByText(/Hide abuse, spam or personal details with a reason/)).toBeTruthy();
    const row = await screen.findByRole("row", { name: /Ana C./ });
    expect(within(row).getByLabelText("4 of 5")).toBeTruthy();
  });
});

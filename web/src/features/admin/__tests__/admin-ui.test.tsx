import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type Column, DataTable } from "@/components/ui/data-table";
import { AppShell } from "@/features/shell/AppShell";
import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { DashboardScreen } from "../DashboardScreen";
import { ReviewsScreen } from "../ReviewsScreen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));

const COUNTS = { approvals: 2, needs_rider: 1, complaints: 0, payments: 3, bills_overdue: 0 };
const REVIEW = {
  id: 5, order_id: 41, shop_name: "Lola's Kitchen", name: "Ana C.", shop_rating: 4, rider_rating: null,
  comment: "Masarap", shop_reply: "", hidden: false, hidden_reason: "", created_at: "2026-12-01T03:00:00Z",
};

let hides: unknown[] = [];

beforeEach(() => {
  hides = [];
  server.use(
    http.get(`${API}/api/admin/counts`, () => HttpResponse.json(COUNTS)),
    http.get(`${API}/api/notifications`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/reviews`, ({ request }) => {
      const hidden = new URL(request.url).searchParams.get("hidden") === "1";
      return HttpResponse.json({
        results: hidden ? [{ ...REVIEW, id: 6, hidden: true, hidden_reason: "Spam" }] : [REVIEW],
        next_page: null,
      });
    }),
    http.post(`${API}/api/admin/reviews/5/hide`, async ({ request }) => {
      hides.push(await request.json());
      return HttpResponse.json({});
    }),
    http.get(`${API}/api/admin/dashboard`, () =>
      HttpResponse.json({
        tiles: { orders_today: 1, delivered_today: 1, open_orders: 0, riders_online: 2, paused_areas: 0 },
        inbox: [],
      }),
    ),
    http.get(`${API}/api/admin/audit`, () =>
      HttpResponse.json([
        { id: 1, who: 1, who_label: "Admin Ana", what: "area.updated", target_type: "area", target_id: "3", before: null, after: null, when: "2026-12-06T02:00:00Z" },
      ]),
    ),
  );
});

type Row = { id: number; name: string; amount: number };
const ROWS: Row[] = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Shop ${String(i + 1).padStart(2, "0")}`, amount: (i * 7) % 25 }));
const COLUMNS: Column<Row>[] = [
  { key: "name", header: "Name", cell: (r) => r.name, sortBy: (r) => r.name },
  { key: "amount", header: "Amount", cell: (r) => r.amount, sortBy: (r) => r.amount, align: "right" },
];

describe("DataTable (UI2)", () => {
  const table = () =>
    render(
      <DataTable caption="Shops" rows={ROWS} columns={COLUMNS} rowKey={(r) => r.id} rowLabel={(r) => r.name} searchText={(r) => r.name} empty="None" />,
    );

  it("pages by 20 and sorts by a column both ways", async () => {
    table();
    expect(screen.getAllByRole("row")).toHaveLength(21);
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getAllByRole("row")).toHaveLength(6);
    await userEvent.click(screen.getByRole("button", { name: "Name" }));
    await userEvent.click(screen.getByRole("button", { name: /Name/ }));
    expect(screen.getByRole("columnheader", { name: /Name/ }).getAttribute("aria-sort")).toBe("descending");
    await userEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getAllByRole("row")[1].getAttribute("aria-label")).toBe("Shop 25");
  });

  it("searches and shows the empty state", async () => {
    table();
    await userEvent.type(screen.getByLabelText("Search"), "Shop 0");
    expect(screen.getAllByRole("row")).toHaveLength(10);
    await userEvent.clear(screen.getByLabelText("Search"));
    await userEvent.type(screen.getByLabelText("Search"), "zzz");
    expect(screen.getByText("None")).toBeTruthy();
  });
});

describe("ReviewsScreen (UI2)", () => {
  it("lists reviews and hides one with a reason", async () => {
    renderWithQuery(<ReviewsScreen />);
    const row = await screen.findByRole("row", { name: "Ana C. on Lola's Kitchen" });
    expect(within(row).getByLabelText("4 of 5")).toBeTruthy();
    await userEvent.click(within(row).getByRole("button", { name: "Hide" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByLabelText("Spam"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Hide review" }));
    await vi.waitFor(() => expect(hides).toEqual([{ reason: "Spam" }]));
  });

  it("shows hidden reviews with their reason", async () => {
    renderWithQuery(<ReviewsScreen />);
    await screen.findByRole("row", { name: /Ana C./ });
    await userEvent.click(screen.getByRole("tab", { name: "Hidden" }));
    expect(await screen.findByText("Hidden: Spam")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Hide" })).toBeNull();
  });

  it("error state", async () => {
    server.use(http.get(`${API}/api/admin/reviews`, () => HttpResponse.json({}, { status: 500 })));
    renderWithQuery(<ReviewsScreen />);
    expect(await screen.findByText("Reviews could not be loaded.")).toBeTruthy();
  });
});

describe("admin shell and dashboard (UI2)", () => {
  it("groups the sidebar and shows waiting badges", async () => {
    renderWithQuery(
      <AppShell role="admin">
        <p>Body</p>
      </AppShell>,
    );
    const side = screen.getByRole("navigation", { name: "Main" });
    for (const group of ["Today", "People", "Money", "Places", "Trust", "System"]) {
      expect(within(side).getByText(group)).toBeTruthy();
    }
    const approvals = within(side).getByRole("link", { name: /Approvals/ });
    expect(await within(approvals).findByText("2")).toBeTruthy();
    expect(within(within(side).getByRole("link", { name: /Complaints/ })).queryByText("0")).toBeNull();
  });

  it("the dashboard shows what needs you and the recent activity", async () => {
    renderWithQuery(<DashboardScreen />);
    const needs = (await screen.findByRole("heading", { name: "Needs you" })).closest("section")!;
    const payments = within(needs).getByRole("link", { name: /Payments to check/ });
    expect(payments.getAttribute("href")).toBe("/admin/money");
    expect(within(payments).getByText("3")).toBeTruthy();
    expect(await screen.findByText("Admin Ana")).toBeTruthy();
    expect(screen.getByText(/area updated/i)).toBeTruthy();
  });
});

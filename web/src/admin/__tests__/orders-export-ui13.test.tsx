import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { OrdersDesk } from "../orders/OrdersDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/orders",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

let count = 2;
let exported: URL[] = [];
let exportStatus = 200;
beforeEach(() => {
  nav.search = "";
  count = 2;
  exported = [];
  exportStatus = 200;
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  server.use(
    http.get(`${API}/api/admin/dispatch`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/riders`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/areas`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/orders-table`, () => HttpResponse.json({ columns: [{ key: "id" }, { key: "status" }] })),
    http.get(`${API}/api/admin/orders/browse`, () =>
      HttpResponse.json({ count, page: 1, page_size: 10, views: { needs_rider: 0, in_progress: 0, delivered: 0, ended: 0 }, results: [] }),
    ),
    http.get(`${API}/api/admin/orders/export`, ({ request }) => {
      exported.push(new URL(request.url));
      if (exportStatus !== 200) return HttpResponse.json({ detail: "Too many exports. Try again later." }, { status: exportStatus });
      return new HttpResponse("a,b\n", { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="openow-orders.csv"' } });
    }),
  );
});

const render = () => renderWithQuery(<AdminRoot><OrdersDesk initialId={null} /></AdminRoot>);

describe("Export the Orders list (UI13-4)", () => {
  it("Export → Excel asks first with the count and filters in words, then downloads with the same filters", async () => {
    nav.search = "status=delivered&payment=online";
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Export" }));
    const menu = screen.getByRole("menu", { name: "Export as" });
    expect(within(menu).getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["CSV", "Excel (.xlsx)", "PDF"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Excel (.xlsx)" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Export 2 orders as Excel?" });
    expect(dialog.textContent).toContain("Status: Delivered");
    expect(dialog.textContent).toContain("Payment: Online");
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await vi.waitFor(() => expect(exported).toHaveLength(1));
    const url = exported[0];
    expect([url.searchParams.get("format"), url.searchParams.get("status"), url.searchParams.get("payment")]).toEqual(["xlsx", "delivered", "online"]);
    expect(url.searchParams.get("page")).toBeNull();
    await vi.waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
  });

  it("a long PDF says only the first 2,000 are included", async () => {
    count = 3000;
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Export" }));
    await user.click(screen.getByRole("menuitem", { name: "PDF" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Export 2,000 orders as PDF?" });
    expect(dialog.textContent).toContain("Only the first 2,000 of 3,000");
  });

  it("nothing to export: the button is off", async () => {
    count = 0;
    render();
    const button = await screen.findByRole("button", { name: "Export" });
    await vi.waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true));
  });

  it("a refused export shows why", async () => {
    exportStatus = 429;
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Export" }));
    await user.click(screen.getByRole("menuitem", { name: "CSV" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Export" }));
    expect(await screen.findByText(/Too many exports/)).toBeTruthy();
  });
});

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { CashDesk } from "../money/CashDesk";
import { PERSONAL_SECTIONS } from "../settings/sections";
import { SettingsDesk } from "../settings/SettingsDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "", pathname: "/admin/settings" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const VIEWS = {
  money: { tiles: ["today", "cash"], list: "payments" },
  bills: { tiles: ["billed", "collected", "open", "overdue", "shops"], status: "auto", month: "last_full" },
  complaints: { tiles: ["open", "old", "week", "took", "blocked"], list: "open", order: "oldest", show_blocks: true },
  reviews: { tiles: ["shop", "rider", "week", "low", "hidden"], list: "all" },
  reports: { section: "overview", range: "7", compare: true },
};
const puts: { page: string; body: unknown }[] = [];

beforeEach(() => {
  nav.search = "";
  nav.pathname = "/admin/settings";
  puts.length = 0;
  server.use(
    http.get(`${API}/api/admin/settings`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/page-views`, () => HttpResponse.json(VIEWS)),
    http.put(`${API}/api/admin/preferences/page-views/:page`, async ({ params, request }) => {
      const body = await request.json();
      puts.push({ page: String(params.page), body });
      return HttpResponse.json({ ...VIEWS, [String(params.page)]: body });
    }),
    http.get(`${API}/api/admin/money/summary`, () =>
      HttpResponse.json({ cash_problems: 1, payments_to_check: 2, returns_waiting: 0, cash_with_riders: "10.00", collected_today: "20.00" }),
    ),
    http.get(`${API}/api/admin/cash-cases`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/money/payments`, () => HttpResponse.json({ results: [], next_page: null, count: 0 })),
  );
});

describe("page views in Settings (UI23-5)", () => {
  it("five new sections, findable by search words", () => {
    const ids = PERSONAL_SECTIONS.map((s) => s.id);
    for (const id of ["cash-view", "bills-view", "complaints-view", "reviews-view", "reports-view"]) expect(ids).toContain(id);
    expect(PERSONAL_SECTIONS.find((s) => s.id === "bills-view")?.keywords).toContain("monthly bills");
  });

  it("Starts on: saves the page's choice", async () => {
    nav.search = "section=cash-view&tab=start";
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><SettingsDesk /></AdminRoot>);
    const group = await screen.findByRole("radiogroup", { name: "Open on" });
    await user.click(within(group).getByRole("radio", { name: "Returns" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(puts).toEqual([{ page: "money", body: { tiles: ["today", "cash"], list: "returns" } }]));
  });

  it("tiles: fewer than two can't be saved", async () => {
    nav.search = "section=cash-view&tab=tiles";
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><SettingsDesk /></AdminRoot>);
    await screen.findByRole("heading", { name: "Tiles on top" });
    await user.click(screen.getAllByRole("button", { name: /^Remove/ })[0]);
    const confirm = await screen.findByRole("alertdialog").catch(() => null);
    if (confirm) await user.click(within(confirm).getByRole("button", { name: /Remove/ }));
    expect(await screen.findByText("Keep at least 2 tiles.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("the pages follow the saved view (UI23-5)", () => {
  it("Cash & payments: only the chosen tiles, in order; opens on the saved list", async () => {
    nav.pathname = "/admin/money";
    renderWithQuery(<AdminRoot><CashDesk /></AdminRoot>);
    const tiles = await screen.findByRole("group", { name: "Money at a glance" });
    await vi.waitFor(() => expect(within(tiles).getAllByRole("listitem").map((li) => li.firstChild?.textContent)).toEqual(["Collected today", "Cash problems"]));
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: /Online payments/ }).getAttribute("aria-checked")).toBe("true"));
  });

  it("a URL choice beats the saved one", async () => {
    nav.pathname = "/admin/money";
    nav.search = "tab=returns";
    renderWithQuery(<AdminRoot><CashDesk /></AdminRoot>);
    await screen.findByRole("group", { name: "Money at a glance" });
    expect(screen.getByRole("radio", { name: /Returns/ }).getAttribute("aria-checked")).toBe("true");
  });
});

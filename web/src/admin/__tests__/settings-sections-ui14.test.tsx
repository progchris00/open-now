import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { PERSONAL_SECTIONS, resolveSection } from "../settings/sections";
import { SettingsDesk } from "../settings/SettingsDesk";
import { ADMIN_TABLES } from "../ui/tableKeys";
import { tableKey } from "../ui/tablePrefs";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

beforeEach(() => {
  nav.search = "";
  router.replace.mockReset();
  server.use(
    http.get(`${API}/api/admin/settings`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/orders-table`, () => HttpResponse.json({ columns: [{ key: "id" }, { key: "status" }] })),
  );
});

const render = () => renderWithQuery(<AdminRoot><SettingsDesk /></AdminRoot>);

describe("settings sections come from one list (UI14-2)", () => {
  it("every personal section has an id, label, summary, scope and keywords", () => {
    for (const s of PERSONAL_SECTIONS) {
      expect(s.label && s.summary && s.keywords.length).toBeTruthy();
      expect(s.scope).toBe("you");
    }
    expect(PERSONAL_SECTIONS.map((s) => s.id)).toEqual(["dashboard", "search", "orders-page", "today-view", "shop-page", "rider-page", "cash-view", "bills-view", "complaints-view", "reviews-view", "reports-view", "rows-per-page"]);
  });

  it("old section ids still land in the right place", () => {
    expect(resolveSection("orders-table", null)).toEqual({ section: "orders-page", tab: "columns" });
    expect(resolveSection("orders-filters", null)).toEqual({ section: "orders-page", tab: "filters" });
    expect(resolveSection("orders-page", "filters")).toEqual({ section: "orders-page", tab: "filters" });
    expect(resolveSection("orders-page", "nope")).toEqual({ section: "orders-page", tab: "columns" });
    expect(resolveSection("tables", null)).toEqual({ section: "rows-per-page", tab: null });
    expect(resolveSection("orders-page", "tables")).toEqual({ section: "rows-per-page", tab: null });
  });

  it("Orders view holds its three tabs", async () => {
    nav.search = "section=orders-page";
    const user = userEvent.setup();
    render();
    const tabs = await screen.findByRole("tablist", { name: "Orders view" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual(["What each order shows", "Ways to narrow the list", "Tiles on top"]);
    expect(await screen.findByRole("heading", { name: "What each order shows" })).toBeTruthy();
    await user.click(within(tabs).getByRole("tab", { name: "Ways to narrow the list" }));
    expect(router.replace).toHaveBeenCalledWith("/admin/settings?section=orders-page&tab=filters", { scroll: false });
  });
});

describe("every admin table is in Settings → Tables (UI14-2)", () => {
  it("each Table's caption or prefKey is listed", () => {
    const root = join(__dirname, "..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (name !== "__tests__") walk(path);
        } else if (path.endsWith(".tsx")) files.push(path);
      }
    };
    walk(root);
    const listed = new Set(ADMIN_TABLES.map((t) => t.key));
    const used: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const block of text.split("<Table").slice(1)) {
        const head = block.slice(0, 600);
        const pref = head.match(/prefKey="([^"]+)"/)?.[1];
        const caption = head.match(/caption="([^"]+)"/)?.[1];
        if (pref) used.push(pref);
        else if (caption) used.push(tableKey(caption));
      }
    }
    expect(used.length).toBeGreaterThan(8);
    expect(used.filter((k) => !listed.has(k))).toEqual([]);
  });
});

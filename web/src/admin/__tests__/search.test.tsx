import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { CommandPalette, RECENT_KEY } from "../shell/CommandPalette";
import { SearchChoices } from "../settings/SearchChoices";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({ push }) }));

let asked: URLSearchParams[] = [];
let types = ["order", "shop", "rider", "customer", "area", "page", "setting"];
beforeEach(() => {
  push.mockReset();
  asked = [];
  types = ["order", "shop", "rider", "customer", "area", "page", "setting"];
  localStorage.clear();
  server.use(
    http.get(`${API}/api/admin/preferences/search`, () => HttpResponse.json({ types })),
    http.put(`${API}/api/admin/preferences/search`, async ({ request }) => {
      types = ((await request.json()) as { types: string[] }).types;
      return HttpResponse.json({ types });
    }),
    http.get(`${API}/api/admin/search`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        groups: [
          { type: "shop", total: 7, items: [{ label: "Kape ni Juan", detail: "Kalibo · Approved", href: "/admin/shops-today" }] },
          { type: "order", total: 1, items: [{ label: "Order #41", detail: "Kape · New", href: "/admin/orders?open=order-41" }] },
        ],
      });
    }),
  );
});

const open = () => renderWithQuery(<AdminRoot><CommandPalette onClose={() => undefined} /></AdminRoot>);

describe("general search (UI8-1)", () => {
  it("an empty box shows a hint, not results; one letter asks nothing", async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByText(/Search orders, shops, riders, customers, areas and pages/)).toBeTruthy();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await user.type(screen.getByRole("combobox"), "k");
    await new Promise((r) => setTimeout(r, 350));
    expect(asked).toHaveLength(0);
  });

  it("grouped results in a fixed order, with totals, and Enter opens the first", async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByRole("combobox"), "kape");
    const orders = await screen.findByRole("group", { name: "Orders" });
    const shops = screen.getByRole("group", { name: "Shops" });
    expect(orders.compareDocumentPosition(shops) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(shops).getByText("7 found")).toBeTruthy();
    expect(asked.at(-1)!.get("q")).toBe("kape");
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/admin/orders?open=order-41");
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)).toEqual(["kape"]);
  });

  it("recent searches show in the empty box and can be cleared", async () => {
    localStorage.setItem(RECENT_KEY, JSON.stringify(["kape", "0917"]));
    const user = userEvent.setup();
    open();
    expect(screen.getByRole("button", { name: "kape" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear recent searches" }));
    expect(screen.queryByRole("button", { name: "kape" })).toBeNull();
  });

  it("only the types this admin chose are searched", async () => {
    types = ["order", "page"];
    const user = userEvent.setup();
    open();
    await user.type(screen.getByRole("combobox"), "kape");
    await vi.waitFor(() => expect(asked.at(-1)?.get("types")).toBe("order"));
  });
});

describe("settings: what search covers (UI8-1)", () => {
  it("tick and save; at least one stays on", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminRoot><SearchChoices /></AdminRoot>);
    const group = await screen.findByRole("group", { name: "Search covers" });
    for (const name of ["Shops", "Riders", "Customers", "Areas", "Pages", "Settings"]) {
      await user.click(within(group).getByRole("checkbox", { name }));
    }
    expect((within(group).getByRole("checkbox", { name: "Orders" }) as HTMLInputElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Save search" }));
    await vi.waitFor(() => expect(types).toEqual(["order"]));
  });
});

describe("no blue rectangle in the search dialog (UI12-0)", () => {
  it("the search box uses the plain focus style; the row underlines in green instead", async () => {
    open();
    const input = screen.getByRole("combobox", { name: "Search Openow" });
    expect(input.hasAttribute("data-plain-focus")).toBe(true);
    expect(input.parentElement!.className).toContain("focus-within:border-ad-green");
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(__dirname, "..", "..", "app", "globals.css"), "utf8");
    // More specific than the site-wide input focus rule, so it wins.
    expect(css).toMatch(/\[data-admin\] input\[data-plain-focus\]:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):focus-visible \{[^}]*outline: none;[^}]*border-color: transparent;/);
    expect(screen.getByRole("listbox").hasAttribute("data-plain-focus")).toBe(true);
  });
});

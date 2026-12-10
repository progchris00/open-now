import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { changedKeys, isDangerous, parseValue, SettingsDesk, toText } from "../settings/SettingsDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const S = (key: string, value: unknown, description = "") => ({ key, value, description, updated_by: null, updated_at: "2026-12-01T00:00:00Z" });
let settings = [
  S("accept_timeout_minutes", 5, "How long a shop has to accept."),
  S("delivery_base_fee", 40, "Before distance."),
  S("in_app_directions_enabled", true),
  S("payment_method", "cod"),
  S("document_reminder_days", [7, 3, 1]),
];
let patches: { key: string; body: unknown }[] = [];

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  patches = [];
  settings = settings.map((s) => ({ ...s }));
  server.use(
    http.get(`${API}/api/admin/settings`, () => HttpResponse.json(settings)),
    http.patch(`${API}/api/admin/settings/:key`, async ({ params, request }) => {
      const body = (await request.json()) as { value: unknown };
      patches.push({ key: String(params.key), body });
      if (params.key === "accept_timeout_minutes" && Number(body.value) > 30) {
        return HttpResponse.json({ detail: "Between 1 and 30 minutes." }, { status: 400 });
      }
      return HttpResponse.json(S(String(params.key), body.value));
    }),
    http.get(`${API}/api/admin/preferences/search`, () => HttpResponse.json({ types: ["order", "page"] })),
    http.get(`${API}/api/admin/figures`, () => HttpResponse.json([])),
    http.get(`${API}/api/admin/preferences/dashboard`, () =>
      HttpResponse.json({ figures: ["orders", "sales"], cash: ["bills_due"] }),
    ),
    http.get(`${API}/api/admin/audit`, () =>
      HttpResponse.json([
        { id: 9, who: 1, who_label: "Ana", what: "setting.value", target_type: "setting", target_id: "delivery_base_fee", before: 35, after: 40, when: "2026-12-07T02:00:00Z" },
        { id: 8, who: null, who_label: "", what: "area.updated", target_type: "area", target_id: "2", before: { radius_km: "5", name: "Banga" }, after: { radius_km: "3", name: "Banga" }, when: "2026-12-06T02:00:00Z" },
      ]),
    ),
  );
});

const render = () => renderWithQuery(<AdminRoot><SettingsDesk /></AdminRoot>);

describe("settings helpers (UI4-10)", () => {
  it("values in and out, money is dangerous, changed keys only", () => {
    expect(toText([7, 3, 1])).toBe("7, 3, 1");
    expect(parseValue("7, 3", [1])).toEqual({ value: [7, 3] });
    expect(parseValue("7, x", [1]).problem).toMatch(/commas/);
    expect(parseValue("", 5).problem).toBe("Enter a number.");
    expect(parseValue("12", 5)).toEqual({ value: 12 });
    expect(parseValue("hi", "cod")).toEqual({ value: "hi" });
    expect(isDangerous("delivery_base_fee")).toBe(true);
    expect(isDangerous("accept_timeout_minutes")).toBe(false);
    expect(changedKeys({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual([{ key: "b", before: 2, after: 3 }]);
    expect(changedKeys(35, 40)).toEqual([{ key: "value", before: 35, after: 40 }]);
  });
});

describe("settings (UI4-10)", () => {
  it("one topic at a time, with descriptions, locked shown as locked; search", async () => {
    const user = userEvent.setup();
    nav.search = "section=other";
    const { unmount } = render();
    expect(await screen.findByText("How long a shop has to accept.")).toBeTruthy();
    unmount();
    nav.search = "section=money";
    render();
    expect(await screen.findByText("Locked: cash on delivery only")).toBeTruthy();
    await user.type(screen.getByLabelText("Search settings"), "zzz");
    expect(screen.getByText("No setting matches “zzz”.")).toBeTruthy();
  });

  it("change: before and after, then the server's bound message", async () => {
    const user = userEvent.setup();
    nav.search = "section=other";
    render();
    const box = await screen.findByLabelText(/accept/i, { selector: "input" });
    await user.clear(box);
    await user.type(box, "60");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("5 min")).toBeTruthy();
    expect(within(dialog).getByText("60 min")).toBeTruthy();
    expect(within(dialog).queryByLabelText(/Type CHANGE/)).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Change setting" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Between 1 and 30 minutes.");
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect((box as HTMLInputElement).value).toBe("5");
  });

  it("a money setting needs CHANGE typed", async () => {
    const user = userEvent.setup();
    nav.search = "section=delivery";
    render();
    const box = await screen.findByLabelText("Delivery base fee");
    await user.clear(box);
    await user.type(box, "45");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const dialog = screen.getByRole("alertdialog");
    const go = within(dialog).getByRole("button", { name: "Change setting" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    await user.type(within(dialog).getByLabelText("Type CHANGE to confirm"), "CHANGE");
    await user.click(go);
    expect(await screen.findByText("Delivery base fee changed")).toBeTruthy();
    expect(patches).toEqual([{ key: "delivery_base_fee", body: { value: 45 } }]);
  });

  it("lists save as numbers; a switch confirms", async () => {
    const user = userEvent.setup();
    nav.search = "section=shops";
    const first = render();
    const box = await screen.findByDisplayValue("7, 3, 1");
    await user.clear(box);
    await user.type(box, "5, 1");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Change setting" }));
    await screen.findByText(/changed$/);
    first.unmount();
    nav.search = "section=delivery";
    render();
    await user.click(await screen.findByRole("switch"));
    expect(within(screen.getByRole("alertdialog")).getByText("Off")).toBeTruthy();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Change setting" }));
    await vi.waitFor(() => expect(patches).toHaveLength(2));
    expect(patches).toEqual([
      { key: "document_reminder_days", body: { value: [5, 1] } },
      { key: "in_app_directions_enabled", body: { value: false } },
    ]);
  });
});

describe("two panes (UI8-3)", () => {
  it("the topic list sits on the right on wide screens; the chosen topic on the left", async () => {
    nav.search = "section=dashboard";
    render();
    const list = await screen.findByRole("navigation", { name: "Setting topics" });
    expect(list.className).toContain("lg:order-2");
    const items = within(list).getAllByRole("link").map((a) => a.textContent);
    expect(items.slice(0, 2)).toEqual(["Dashboard", "Search"]);
    expect(items).toContain("Orders");
    expect(within(list).getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")).toBe("page");
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Search" })).toBeNull();
  });

  it("each topic has its own address", async () => {
    nav.search = "section=search";
    render();
    const list = await screen.findByRole("navigation", { name: "Setting topics" });
    expect(within(list).getByRole("link", { name: "Orders" }).getAttribute("href")).toBe("/admin/settings?section=orders");
    expect(await screen.findByRole("group", { name: "Search covers" })).toBeTruthy();
  });

  it("phones: the list first; a topic opens with a back link", async () => {
    nav.search = "";
    const { unmount } = render();
    const list = await screen.findByRole("navigation", { name: "Setting topics" });
    // No topic chosen: the content pane is hidden on phones, shown from lg (first topic).
    expect(list.className).not.toContain("max-lg:hidden");
    unmount();
    nav.search = "section=other";
    render();
    expect((await screen.findByRole("navigation", { name: "Setting topics" })).className).toContain("max-lg:hidden");
    expect(screen.getByRole("link", { name: "‹ Settings" }).getAttribute("href")).toBe("/admin/settings");
  });

  it("searching finds settings in every topic and links to each one", async () => {
    const user = userEvent.setup();
    nav.search = "section=dashboard";
    render();
    await user.type(await screen.findByLabelText("Search settings"), "fee");
    const hit = await screen.findByRole("link", { name: /Delivery base fee/ });
    expect(hit.getAttribute("href")).toBe("/admin/settings?section=delivery#delivery_base_fee");
  });
});

describe("the audit log moved out (UI7-3)", () => {
  it("settings has no audit tab; the old ?tab=audit link goes to /admin/audit", async () => {
    render();
    expect(screen.queryByRole("tab", { name: "Audit log" })).toBeNull();
    unmountAndRedirect();
  });
});

function unmountAndRedirect() {
  nav.search = "tab=audit&open=audit-8";
  render();
  expect(router.replace).toHaveBeenCalledWith("/admin/audit?open=audit-8");
}

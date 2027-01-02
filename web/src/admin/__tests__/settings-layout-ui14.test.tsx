import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { SettingsDesk } from "../settings/SettingsDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/settings",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const base = { updated_by: null, updated_at: "2026-12-01T00:00:00Z", locked: "", prefix: "", suffix: "", subgroup: "", min: 0, max: null, step: 1, danger: false };
const SETTINGS = [
  { ...base, key: "delivery_base_fee", value: 40, description: "Before distance.", label: "Delivery base fee", group: "delivery", kind: "money", prefix: "₱" },
  { ...base, key: "offer_minutes", value: 2, description: "Rider offer.", label: "Time for a rider to accept", group: "delivery", kind: "minutes", suffix: "min" },
  { ...base, key: "otp_expiry_minutes", value: 5, description: "Code life.", label: "Sign-in code valid for", group: "signin", kind: "minutes", suffix: "min" },
];
const GROUPS = [
  { id: "orders", label: "Orders", summary: "Timers.", icon: "shopping-bag" },
  { id: "delivery", label: "Delivery & riders", summary: "Fees and offers.", icon: "bike" },
  { id: "signin", label: "Sign-in & messages", summary: "Codes.", icon: "key" },
  { id: "other", label: "Other", summary: "Ungrouped.", icon: "wrench" },
];
let failSettings = false;

beforeEach(() => {
  nav.search = "";
  failSettings = false;
  router.push.mockReset();
  router.replace.mockReset();
  server.use(
    http.get(`${API}/api/admin/settings`, () => (failSettings ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json(SETTINGS))),
    http.get(`${API}/api/admin/settings/groups`, () => HttpResponse.json(GROUPS)),
    http.get(`${API}/api/admin/preferences/search`, () => HttpResponse.json({ types: ["order", "shop"] })),
    http.get(`${API}/api/admin/preferences/orders-table`, () => HttpResponse.json({ columns: [{ key: "id" }, { key: "status" }] })),
  );
});

const render = () => renderWithQuery(<AdminRoot><SettingsDesk /></AdminRoot>);

describe("Settings layout (UI14-3)", () => {
  it("search on top, then the nav on the left in two labelled groups with counts", async () => {
    render();
    const search = await screen.findByRole("combobox", { name: "Search all settings" });
    const navEl = screen.getByRole("navigation", { name: "Settings sections" });
    // The search comes before the nav in reading order.
    expect(search.compareDocumentPosition(navEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const yours = within(navEl).getByRole("group", { name: "Your console" });
    expect(within(yours).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboard", "Search", "Orders view", "Today's shops view", "Shop page", "Rider page", "Cash & payments view", "Monthly bills view", "Complaints view", "Reviews view", "Reports view", "Rows per page"]);
    const rules = within(navEl).getByRole("group", { name: "Platform rules" });
    const delivery = (await within(rules).findAllByRole("link")).find((l) => l.textContent?.startsWith("Delivery & riders"))!;
    expect(delivery.textContent?.replace(/\s+/g, " ")).toBe("Delivery & riders, 2 settings");
    // Empty groups (Orders here, and Other) are not listed.
    expect(within(rules).queryByRole("link", { name: /^Other/ })).toBeNull();
  });

  it("each section says who it affects", async () => {
    nav.search = "section=delivery";
    const { unmount } = render();
    expect(await screen.findByText("Applies to everyone")).toBeTruthy();
    unmount();
    nav.search = "section=search";
    render();
    expect(await screen.findByText("Only you")).toBeTruthy();
  });

  it("the search finds platform settings and your console sections by keyword, then jumps there", async () => {
    const user = userEvent.setup();
    render();
    const box = await screen.findByRole("combobox", { name: "Search all settings" });
    await user.type(box, "rows per page");
    const list = screen.getByRole("listbox", { name: "Settings found" });
    expect(within(list).getByRole("option", { name: /^Rows per page/ })).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(router.push).toHaveBeenCalledWith("/admin/settings?section=rows-per-page");
    await user.clear(box);
    await user.type(box, "base fee");
    const fee = await within(screen.getByRole("listbox", { name: "Settings found" })).findByRole("option", { name: /Delivery base fee/ });
    expect(fee.textContent).toContain("Delivery & riders");
    await user.click(fee);
    expect(router.push).toHaveBeenLastCalledWith("/admin/settings?section=delivery#delivery_base_fee");
  });

  it("no match says so; Escape clears", async () => {
    const user = userEvent.setup();
    render();
    const box = await screen.findByRole("combobox", { name: "Search all settings" });
    await user.type(box, "zzzz");
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    await user.keyboard("{Escape}");
    expect((box as HTMLInputElement).value).toBe("");
  });

  it("phones: a section picker under the search instead of list then detail", async () => {
    nav.search = "section=delivery";
    const user = userEvent.setup();
    render();
    const picker = (await screen.findByLabelText("Section")) as HTMLSelectElement;
    expect(picker.value).toBe("delivery");
    await user.selectOptions(picker, "orders-page");
    expect(router.replace).toHaveBeenCalledWith("/admin/settings?section=orders-page", { scroll: false });
    expect(screen.queryByRole("link", { name: "‹ Settings" })).toBeNull();
  });

  it("if the settings list fails, your console still works", async () => {
    failSettings = true;
    nav.search = "section=search";
    render();
    expect(await screen.findByRole("group", { name: "Search covers" })).toBeTruthy();
  });

  it("personal sections save from one sticky bar: Save and Discard", async () => {
    nav.search = "section=search";
    const user = userEvent.setup();
    render();
    const covers = await screen.findByRole("group", { name: "Search covers" });
    const bar = screen.getByRole("region", { name: "Save changes" });
    expect((within(bar).getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(covers).getByRole("checkbox", { name: "Riders" }));
    expect(within(bar).getByText("Unsaved changes")).toBeTruthy();
    await user.click(within(bar).getByRole("button", { name: "Discard" }));
    expect((within(covers).getByRole("checkbox", { name: "Riders" }) as HTMLInputElement).checked).toBe(false);
  });
});

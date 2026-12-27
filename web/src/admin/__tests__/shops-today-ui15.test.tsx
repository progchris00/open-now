import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API, server } from "@/test/msw";
import { renderWithQuery } from "@/test/render";

import { AdminRoot } from "../AdminRoot";
import { ShopsTodayDesk } from "../areas/ShopsTodayDesk";

const router = { push: vi.fn(), replace: vi.fn() };
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/shops-today",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const AREAS = [{ id: 1, name: "Kalibo", province: "Aklan", lat: 11.7, lng: 122.37, radius_km: "5.00", paused: false, pause_reason: "" }];
const week = (answer: string | null) => Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-0${i + 1}`, answer: i === 6 ? answer : "usual" }));
const base = { status: "approved", reason: "", message: "", area_id: 1, area_name: "Kalibo", city: "Kalibo", province: "Aklan", category: "Food", lat: 11.7, lng: 122.36 };
const ROWS = [
  { ...base, id: 1, name: "Kape Kalibo", answer: "usual", is_open: true, phone: "+639171110000", hours_today: "8:00 AM – 9:00 PM", checked_in_at: "2026-12-11T06:42:00+08:00", barangay: "Andagaw", last_7: week("usual") },
  { ...base, id: 2, name: "Inasal Haus", answer: null, is_open: false, phone: "+639171110001", hours_today: "10:00 AM – 8:00 PM", checked_in_at: null, barangay: "Poblacion", last_7: week(null) },
  { ...base, id: 3, name: "Bakery", answer: "closed", is_open: false, phone: "", hours_today: "Closed today", checked_in_at: "2026-12-11T05:10:00+08:00", barangay: "Poblacion", last_7: week("closed") },
];
let asked: URLSearchParams[] = [];
let pref: { cards: string[]; columns: { key: string; label?: string }[]; filters: string[] } = { cards: ["open_today", "open_now", "closed_today", "no_answer", "all"], columns: ["shop", "checkin", "hours", "checked_in_at", "now", "reach"].map((key) => ({ key })), filters: ["location", "search"] };

beforeEach(() => {
  router.replace.mockReset();
  nav.search = "";
  asked = [];
  server.use(
    http.get(`${API}/api/areas`, () => HttpResponse.json(AREAS)),
    http.get(`${API}/api/admin/shops-today`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json(ROWS);
    }),
    http.get(`${API}/api/admin/preferences/shops-today`, () => HttpResponse.json(pref)),
  );
});

const render = () => renderWithQuery(<AdminRoot><ShopsTodayDesk /></AdminRoot>);

describe("Today's shops, reorganised (UI15-4)", () => {
  it("summary cards only track (UI16-1); the Show filter narrows the table", async () => {
    const user = userEvent.setup();
    render();
    const cards = await screen.findByRole("group", { name: "Today at a glance" });
    expect(within(cards).queryAllByRole("button")).toHaveLength(0);
    const tiles = within(cards).getAllByRole("listitem").map((t) => t.textContent?.replace(/\s+/g, " ").trim());
    expect(tiles.map((t) => t?.split(" ").slice(0, -1).join(" ") || t)).toBeTruthy();
    expect(tiles[0]).toContain("Open today");
    expect(tiles[0]).toContain("1");
    const show = screen.getByRole("radiogroup", { name: "Show" });
    expect(within(show).getAllByRole("radio").map((r) => r.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "No answer yet 1",
      "Open now 1",
      "Open today 1",
      "Closed today 1",
      "All 3",
    ]);
    expect(within(show).getByRole("radio", { name: /No answer yet/ }).getAttribute("aria-checked")).toBe("true");
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);
    await user.click(within(show).getByRole("radio", { name: /^All/ }));
    expect(router.replace).toHaveBeenCalledWith("/admin/shops-today?show=all", { scroll: false });
  });

  it("the table shows hours today, the check-in time and reach as icons with names, no raw numbers", async () => {
    nav.search = "show=all";
    render();
    const table = await screen.findByRole("table");
    const kape = within(table).getByRole("row", { name: "Kape Kalibo" });
    expect(kape.textContent).toContain("8:00 AM – 9:00 PM");
    expect(kape.textContent).toContain("6:42 AM");
    expect(within(kape).getByRole("link", { name: "Call Kape Kalibo" }).getAttribute("href")).toBe("tel:+639171110000");
    expect(within(kape).getByRole("link", { name: "Text Kape Kalibo" }).getAttribute("href")).toBe("sms:+639171110000");
    expect(within(kape).getByRole("link", { name: "Map of Kape Kalibo" })).toBeTruthy();
    expect(kape.textContent).not.toContain("+639171110000");
    expect(within(table).getByRole("row", { name: "Inasal Haus" }).textContent).toContain("—");
  });

  it("All locations by default; an area or a place narrows the list", async () => {
    const user = userEvent.setup();
    render();
    await screen.findByRole("table");
    expect(asked.at(-1)?.get("area")).toBeNull();
    await user.click(await screen.findByRole("button", { name: /^Filters/ })); // UI26-2: filters open in a popup
    const location = screen.getByLabelText("Location");
    await user.selectOptions(location, "area:1");
    expect(router.replace).toHaveBeenLastCalledWith("/admin/shops-today?area=1", { scroll: false });
  });

  it("clicking a shop opens its day: hours, check-in, last 7 days and reach", async () => {
    nav.search = "show=all";
    const user = userEvent.setup();
    render();
    await user.click(await screen.findByRole("button", { name: "Bakery" }));
    const dialog = await screen.findByRole("dialog", { name: "Bakery" });
    // UI48-2: the new sheet: today's card, the contact row and the calendar.
    expect(within(within(dialog).getByRole("region", { name: "Today" })).getAllByText("Closed today").length).toBeGreaterThan(0);
    expect(within(dialog).getByText("Closed now")).toBeTruthy();
    expect(within(dialog).getByText("No number on file")).toBeTruthy();
    expect(within(dialog).getByRole("table", { name: "Check-ins, last 4 weeks" })).toBeTruthy();
  });

  it("columns come from Settings", async () => {
    nav.search = "show=all";
    pref = { ...pref, columns: [{ key: "shop" }, { key: "barangay", label: "Brgy" }] };
    render();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Shop", "Brgy"]);
  });
});
